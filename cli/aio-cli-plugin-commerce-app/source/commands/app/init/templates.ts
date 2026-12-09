/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, normalize } from "node:path";
import { gunzipSync } from "node:zlib";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { emphasize, formatList } from "@adobe/aio-cli-lib-commerce/output";
import {
  getPackageManager,
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import {
  nonEmptyStringValueSchema,
  parseOrThrow,
} from "@aio-commerce-sdk/runtime-utils/valibot";
import ky, { HTTPError } from "ky";
import { dependencyTypes, parse as parseLock } from "lockparse";
import { unpackTar } from "modern-tar";
import { LOCKS } from "package-manager-detector/constants";
import * as v from "valibot";

import {
  LOCK_FILES,
  namedPackageManager,
} from "#commands/app/init/package-manager";
import { isLibAppTooOld, LIB_APP, MINIMUM_LIB_APP_VERSION } from "#lib/project";
import shippedCatalog from "#templates.json" with { type: "json" };

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { PackageManagerName } from "@adobe/aio-cli-lib-commerce/project";
import type { ParsedTarEntryWithData } from "modern-tar";

/** The fields of a template's `package.json` that `lockparse` reads. */
const TemplatePackageJsonSchema = v.looseObject({
  dependencies: v.optional(v.record(v.string(), v.string())),
  devDependencies: v.optional(v.record(v.string(), v.string())),
  optionalDependencies: v.optional(v.record(v.string(), v.string())),
  peerDependencies: v.optional(v.record(v.string(), v.string())),
});

/** The template catalog on the SDK repository's default branch. */
const CATALOG_URL =
  "https://raw.githubusercontent.com/adobe/aio-commerce-sdk/HEAD/cli/aio-cli-plugin-commerce-app/templates.json";

const CATALOG_TIMEOUT_MS = 5000;
const DOWNLOAD_TIMEOUT_MS = 60_000;

/** The groups the init prompt offers the templates in. */
export const TEMPLATE_GROUPS = [
  { label: "Starter kits", value: "starter-kit" },
  { label: "Samples", value: "sample" },
  { label: "Reference apps", value: "reference-app" },
] as const;

/**
 * The prefix of a `--template` value that names a folder of a GitHub repository instead of a
 * catalog entry.
 */
const GITHUB_PREFIX = "github:";
/** An `<owner>/<repo>` GitHub repository name. */
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/u;

/** A template of the catalog. */
const TemplateSchema = v.object({
  description: v.string(),
  group: v.picklist(TEMPLATE_GROUPS.map(({ value }) => value)),
  name: nonEmptyStringValueSchema("name"),
  path: v.string(),
  repository: v.pipe(v.string(), v.regex(REPOSITORY)),
});

/** The template catalog. */
const CatalogSchema = v.object({ templates: v.array(TemplateSchema) });

/** An App Management app of the catalog, in a GitHub repository. */
export type Template = v.InferOutput<typeof TemplateSchema>;

/**
 * The folder of a GitHub repository that `init --template` starts from, at `ref`, else at the
 * default branch.
 */
export type TemplateSource = Pick<Template, "name" | "path" | "repository"> & {
  ref?: string;
};

/**
 * Loads the template catalog from GitHub, else the copy shipped with the plugin.
 *
 * @param diagnostics - The command's diagnostics, which says when the shipped copy is used.
 */
export async function loadTemplateCatalog(diagnostics: Diagnostics) {
  try {
    const remote = await ky
      .get(CATALOG_URL, { retry: 0, timeout: CATALOG_TIMEOUT_MS })
      .json();

    return parseOrThrow(
      CatalogSchema,
      remote,
      "The template catalog on GitHub is invalid.",
    ).templates;
  } catch (error) {
    diagnostics.debug(
      "Using the template catalog shipped with the plugin.",
      error,
    );

    return parseOrThrow(
      CatalogSchema,
      shippedCatalog,
      "The template catalog of the plugin is invalid.",
    ).templates;
  }
}

/**
 * Finds a template of the catalog by name.
 *
 * @throws A {@link CommandError} If the catalog has no template of that name.
 */
function findTemplate(catalog: Template[], name: string) {
  const template = catalog.find((entry) => entry.name === name);

  if (!template) {
    throw new CommandError({
      code: "template-not-found",
      exit: "not-found",
      hint: `Use one of: ${catalog.map((entry) => entry.name).join(", ")}. For a folder of another GitHub repository, pass ${GITHUB_PREFIX}<owner>/<repo>/<path>.`,
      message: `There is no template named ${name}.`,
    });
  }

  return template;
}

/**
 * Splits a `--template` value into the template and the ref after `#`.
 *
 * @param value - The value of `--template`.
 */
export function splitTemplateRef(value: string) {
  const separator = value.indexOf("#");

  return separator === -1
    ? { ref: undefined, spec: value }
    : {
        ref: value.slice(separator + 1) || undefined,
        spec: value.slice(0, separator),
      };
}

/**
 * Resolves the template that a `--template` value names: `<name>` of the catalog, or
 * `github:<owner>/<repo>/<path>` for a folder of any GitHub repository, either one with `#<ref>`
 * for a branch, tag or commit.
 *
 * @param value - The value of `--template`.
 * @param diagnostics - The command's diagnostics.
 *
 * @throws A {@link CommandError} If the catalog has no template of that name, or the repository
 * isn't `<owner>/<repo>`.
 */
export async function resolveTemplate(
  value: string,
  diagnostics: Diagnostics,
): Promise<TemplateSource> {
  const { ref, spec } = splitTemplateRef(value);

  if (!spec.startsWith(GITHUB_PREFIX)) {
    return {
      ...findTemplate(await loadTemplateCatalog(diagnostics), spec),
      ref,
    };
  }

  const [owner = "", repo = "", ...path] = spec
    .slice(GITHUB_PREFIX.length)
    .split("/");

  const repository = `${owner}/${repo}`;

  if (!REPOSITORY.test(repository)) {
    throw new CommandError({
      code: "invalid-usage",
      exit: "usage",
      hint: `Pass ${GITHUB_PREFIX}<owner>/<repo>/<path>, with #<ref> for a branch, tag or commit.`,
      message: `${value} names no GitHub repository.`,
    });
  }

  return {
    name: spec,
    path: path.filter(Boolean).join("/"),
    ref,
    repository,
  };
}

/** Where the template lives on GitHub, for people. */
function templateUrl({ path, ref, repository }: TemplateSource) {
  const url = `https://github.com/${repository}`;

  if (!(path || ref)) {
    return url;
  }

  return `${url}/tree/${ref ?? "HEAD"}/${path}`;
}

/**
 * Downloads the repository of the template at its ref and unpacks it.
 *
 * @throws A {@link CommandError} If the repository or the ref doesn't exist, or the download fails.
 */
async function downloadRepository(template: TemplateSource) {
  const url = `https://codeload.github.com/${template.repository}/tar.gz/${template.ref ?? "HEAD"}`;

  try {
    const archive = await ky
      .get(url, { timeout: DOWNLOAD_TIMEOUT_MS })
      .arrayBuffer();

    return await unpackTar(gunzipSync(archive));
  } catch (error) {
    if (
      error instanceof HTTPError &&
      error.response.status === HTTP_NOT_FOUND
    ) {
      throw new CommandError(
        {
          code: "template-not-found",
          exit: "not-found",
          hint: "Check the repository and the ref of the template.",
          message: `${templateUrl(template)} does not exist.`,
        },
        { cause: error },
      );
    }

    throw new CommandError(
      {
        code: "template-download-failed",
        hint: "Check the connection to github.com, then try again.",
        message: `The ${template.name} template could not be downloaded from ${templateUrl(template)}. ${stringifyError(error)}`,
      },
      { cause: error },
    );
  }
}

/** A file of a template, with its path relative to the template folder. */
type TemplateFile = { data: Uint8Array; path: string };

/** The template's files from the repository archive. */
function templateFiles(
  entries: ParsedTarEntryWithData[],
  template: TemplateSource,
) {
  const prefix = template.path ? `${template.path}/` : "";
  const files: TemplateFile[] = [];

  for (const { data, header } of entries) {
    // GitHub puts every file of the archive under a folder named after the repository and ref.
    const path = header.name.slice(header.name.indexOf("/") + 1);
    const relativePath = path.slice(prefix.length);
    const isInside =
      header.type === "file" &&
      path.startsWith(prefix) &&
      !isAbsolute(relativePath) &&
      !normalize(relativePath).startsWith("..");

    if (isInside) {
      files.push({ data: data ?? new Uint8Array(), path: relativePath });
    }
  }

  return files;
}

/**
 * The files of a folder that decide its package manager: the lock files, `rush.json` and
 * `package.json`.
 */
const DETECTION_FILES = new Set([
  ...Object.keys(LOCKS),
  "rush.json",
  "package.json",
]);

/** The lock files `lockparse` reads, by name, in the order a package manager prefers them. */
const READABLE_LOCKS = [
  "npm-shrinkwrap.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
];

/**
 * Detects the package manager of files that aren't on disk yet, as `getPackageManager` would
 * once they are written.
 *
 * @param files - The content of each of {@link DETECTION_FILES} the project has, by path.
 */
async function detectPackageManagerOfFiles(files: Map<string, string>) {
  const dir = await mkdtemp(join(tmpdir(), "aio-commerce-detect-"));
  try {
    await Promise.all(
      [...files].map(async ([name, content]) => {
        await writeFile(join(dir, name), content);
      }),
    );

    const packageManager = await getPackageManager(dir, { stopAt: dir });
    return packageManager.name;
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

/**
 * The lib-app version that the lock file of `packageManager` pins, or `undefined` when there is no
 * lock file `lockparse` can read for it, or the lock doesn't pin lib-app.
 *
 * @param packageManager - The project's package manager.
 * @param files - The content of each of {@link DETECTION_FILES} the project has, by path.
 */
async function lockedLibAppVersion(
  packageManager: string,
  files: Map<string, string>,
) {
  const file = READABLE_LOCKS.find(
    (name) => LOCKS[name] === packageManager && files.has(name),
  );

  const content = file === undefined ? undefined : files.get(file);

  if (file === undefined || content === undefined) {
    return;
  }

  const packageJson = files.get("package.json");
  try {
    const { root } = await parseLock(
      content,
      // lockparse names npm's lock type `npm`, and knows only `package-lock.json` by file name.
      file === "npm-shrinkwrap.json" ? "npm" : file,
      packageJson === undefined
        ? undefined
        : parseOrThrow(TemplatePackageJsonSchema, JSON.parse(packageJson)),
    );

    return dependencyTypes
      .flatMap((type) => root[type])
      .find((dependency) => dependency.name === LIB_APP)?.version;
  } catch {
    // A lock that lockparse can't read pins nothing.
  }
}

/**
 * Checks that the lib-app that the lock file of the package manager pins is one this plugin reads.
 *
 * @param template - The template, for the error.
 * @param packageManager - The package manager whose lock file counts, else the template's.
 * @param files - The template's files.
 *
 * @throws A {@link CommandError} If the pinned version is older than the plugin's minimum.
 */
async function requireUsableLockedLibApp(
  template: TemplateSource,
  packageManager: PackageManagerName | undefined,
  files: TemplateFile[],
) {
  const decoder = new TextDecoder();
  const detectionFiles = new Map(
    files
      .filter(({ path }) => DETECTION_FILES.has(path))
      .map(({ data, path }) => [path, decoder.decode(data)]),
  );

  const lockOwner =
    packageManager ?? (await detectPackageManagerOfFiles(detectionFiles));
  const version = await lockedLibAppVersion(lockOwner, detectionFiles);

  if (version && isLibAppTooOld(version)) {
    throw new CommandError({
      code: "template-incompatible",
      hint: `The template must be updated to ${LIB_APP} ${emphasize(MINIMUM_LIB_APP_VERSION)} or later. Pick another template, or report it at https://github.com/${template.repository}/issues.`,
      message: `The ${template.name} template's ${lockOwner} lock file pins ${LIB_APP} ${emphasize(version)}, and this plugin needs ${emphasize(MINIMUM_LIB_APP_VERSION)} or later.`,
    });
  }
}

/**
 * Removes the `packageManager` field of `package.json` in `root` when it names another package
 * manager.
 *
 * @param root - The project root.
 * @param packageManager - The package manager the project installs with.
 */
async function dropOtherPackageManagerField(
  root: string,
  packageManager: PackageManagerName,
) {
  const files = new ProjectDraft(root);
  const field = (await files.readPackageJson())?.packageManager;

  if (field === undefined || namedPackageManager(field) === packageManager) {
    return;
  }

  await files.editPackageJson((pkg) => {
    pkg.packageManager = undefined;
  });
  await files.commit();
}

/**
 * Downloads the template from GitHub and writes its files to `root`. With a package manager that no
 * lock file of the template belongs to, it leaves those lock files out and removes a
 * `packageManager` field that names another package manager. It checks before it writes anything
 * that the lock file it keeps doesn't pin a lib-app older than this plugin reads, and that no file
 * it writes exists in `root`.
 *
 * @param template - The template to download.
 * @param root - The folder to write it to.
 * @param packageManager - The package manager the project installs with, else the template's.
 *
 * @returns How many files it wrote, the lock files it left out, and where the template lives on
 * GitHub, for people.
 * @throws A {@link CommandError} If the download fails, the repository has no such folder, the lock
 * file pins a lib-app that is too old, or a file of the template already exists in `root`.
 */
export async function copyTemplate(
  template: TemplateSource,
  root: string,
  packageManager?: PackageManagerName,
) {
  const all = templateFiles(await downloadRepository(template), template);

  if (all.length === 0) {
    throw new CommandError({
      code: "template-not-found",
      exit: "not-found",
      hint: "Check the folder of the template, or pick another template.",
      message: `${templateUrl(template)} has no files.`,
    });
  }

  const locks = all
    .map(({ path }) => path)
    .filter((path) => LOCK_FILES.has(path));
  const keepsLocks =
    packageManager === undefined ||
    locks.some((path) => LOCK_FILES.get(path) === packageManager);
  const replacedLocks = keepsLocks ? [] : locks;
  const files = all.filter(({ path }) => !replacedLocks.includes(path));

  if (keepsLocks) {
    await requireUsableLockedLibApp(template, packageManager, files);
  }

  const conflicts = files
    .map(({ path }) => path)
    .filter((path) => existsSync(join(root, path)));

  if (conflicts.length > 0) {
    throw new CommandError({
      code: "would-overwrite",
      hint: `Run the command in an empty folder, or move these files away:\n${formatList(conflicts)}`,
      message: `The ${template.name} template would overwrite files in ${root}.`,
    });
  }

  await Promise.all(
    files.map(async ({ data, path }) => {
      const target = join(root, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
    }),
  );

  if (packageManager !== undefined) {
    await dropOtherPackageManagerField(root, packageManager);
  }

  return { count: files.length, replacedLocks, url: templateUrl(template) };
}
