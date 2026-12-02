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
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";
import { gunzipSync } from "node:zlib";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import ky, { HTTPError } from "ky";
import { generateCode, parseModule } from "magicast";
import { getDefaultExportOptions } from "magicast/helpers";
import { unpackTar } from "modern-tar";
import * as v from "valibot";

import { CommandError, ExitCode } from "#base/error";
import { formatList } from "#output/style";
import {
  isLibAppTooOld,
  LIB_APP,
  MINIMUM_LIB_APP_VERSION,
} from "#project/lib-app";
import {
  detectPackageManagerOfFiles,
  lockedVersion,
} from "#project/package-manager";
import { findAppConfigFile } from "#project/root";

import shippedCatalog from "../../templates.json" with { type: "json" };

import type { ILogObj, Logger } from "tslog";

/** The catalog on the default branch of the SDK repository, so a new template needs no plugin release. */
const CATALOG_URL =
  "https://raw.githubusercontent.com/adobe/aio-commerce-sdk/HEAD/cli/aio-cli-plugin-commerce-app/templates.json";

const CATALOG_TIMEOUT_MS = 5000;
const DOWNLOAD_TIMEOUT_MS = 60_000;

/** The groups the init prompt offers the templates in. */
export const TEMPLATE_GROUPS = {
  "starter-kit": "Starter kits",
  sample: "Samples",
} as const;

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/u;

/** The prefix of a `--template` value that names a folder of a GitHub repository instead of a catalog entry, as giget writes it. */
const GITHUB_PREFIX = "github:";

const TemplateSchema = v.object({
  description: v.string(),
  group: v.picklist(
    Object.keys(TEMPLATE_GROUPS) as (keyof typeof TEMPLATE_GROUPS)[],
  ),
  name: v.pipe(v.string(), v.nonEmpty()),
  path: v.string(),
  repository: v.pipe(v.string(), v.regex(REPOSITORY)),
});

const CatalogSchema = v.object({ templates: v.array(TemplateSchema) });

/** An App Management app of the catalog, in a GitHub repository. */
export type Template = v.InferOutput<typeof TemplateSchema>;

/** The folder of a GitHub repository that `init --template` starts from, at `ref`, else at the default branch. */
export type TemplateSource = Pick<Template, "name" | "path" | "repository"> & {
  ref?: string;
};

const SPACES = / /gu;

/** The id of an app with this display name. */
export function appId(name: string) {
  return name.toLowerCase().replace(SPACES, "-");
}

/** The template catalog from GitHub, else the copy shipped with the plugin. */
export async function loadTemplateCatalog(logger: Logger<ILogObj>) {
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
    logger.debug("Using the template catalog shipped with the plugin.", error);

    return parseOrThrow(
      CatalogSchema,
      shippedCatalog,
      "The template catalog of the plugin is invalid.",
    ).templates;
  }
}

/**
 * Finds a template of the catalog by name.
 * @throws A {@link CommandError} If the catalog has no template of that name.
 */
function findTemplate(catalog: Template[], name: string) {
  const template = catalog.find((entry) => entry.name === name);

  if (!template) {
    throw new CommandError({
      code: "template-not-found",
      exitCode: ExitCode.NotFound,
      hint: `Use one of: ${catalog.map((entry) => entry.name).join(", ")}. For a folder of another GitHub repository, pass ${GITHUB_PREFIX}<owner>/<repo>/<path>.`,
      message: `There is no template named ${name}.`,
    });
  }

  return template;
}

/**
 * The template that a `--template` value names: `<name>` of the catalog, or `github:<owner>/<repo>/<path>`
 * for a folder of any GitHub repository, either one with `#<ref>` for a branch, tag or commit.
 * @throws A {@link CommandError} If the catalog has no template of that name, or the repository isn't `<owner>/<repo>`.
 */
export async function resolveTemplate(
  value: string,
  logger: Logger<ILogObj>,
): Promise<TemplateSource> {
  const separator = value.indexOf("#");
  const spec = separator === -1 ? value : value.slice(0, separator);

  const ref =
    separator === -1 ? undefined : value.slice(separator + 1) || undefined;

  if (!spec.startsWith(GITHUB_PREFIX)) {
    return { ...findTemplate(await loadTemplateCatalog(logger), spec), ref };
  }

  const [owner = "", repo = "", ...path] = spec
    .slice(GITHUB_PREFIX.length)
    .split("/");

  const repository = `${owner}/${repo}`;

  if (!REPOSITORY.test(repository)) {
    throw new CommandError({
      code: "invalid-usage",
      exitCode: ExitCode.Usage,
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
export function templateUrl({ path, ref, repository }: TemplateSource) {
  return `https://github.com/${repository}${path || ref ? `/tree/${ref ?? "HEAD"}/${path}` : ""}`;
}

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
          exitCode: ExitCode.NotFound,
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

/** The template's files from the repository archive, with paths relative to the template folder. */
function templateFiles(
  entries: Awaited<ReturnType<typeof unpackTar>>,
  template: TemplateSource,
) {
  const prefix = template.path ? `${template.path}/` : "";

  return entries.flatMap(({ data, header }) => {
    // GitHub puts every file of the archive under a folder named after the repository and ref.
    const path = header.name.slice(header.name.indexOf("/") + 1);
    const relativePath = path.slice(prefix.length);

    const isInside =
      header.type === "file" &&
      path.startsWith(prefix) &&
      !isAbsolute(relativePath) &&
      !normalize(relativePath).startsWith("..");

    return isInside
      ? [{ data: data ?? new Uint8Array(), path: relativePath }]
      : [];
  });
}

/**
 * Downloads the template from GitHub and checks that it can be written to `root`, without writing anything.
 *
 * @returns A function that writes the template's files to `root` and returns how many it wrote.
 * @throws A {@link CommandError} If the download fails, the repository has no such folder, the
 * lock file of the template's package manager pins a lib-app older than this plugin reads, or a file of the template already exists in `root`.
 */
export async function prepareTemplate(template: TemplateSource, root: string) {
  const files = templateFiles(await downloadRepository(template), template);

  if (files.length === 0) {
    throw new CommandError({
      code: "template-not-found",
      exitCode: ExitCode.NotFound,
      hint: "Check the folder of the template, or pick another template.",
      message: `${templateUrl(template)} has no files.`,
    });
  }

  await requireUsableLockedLibApp(template, files);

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

  return async () => {
    for (const { data, path } of files) {
      const target = join(root, path);

      // biome-ignore lint/performance/noAwaitInLoops: a file's folder must exist before the file.
      await mkdir(dirname(target), { recursive: true });

      await writeFile(target, data);
    }

    return files.length;
  };
}

/**
 * Checks that the lib-app that the lock file of the template's package manager pins is one this
 * plugin reads. A template without that pin is checked after the install instead.
 * @throws A {@link CommandError} If the pinned version is older than the plugin's minimum.
 */
async function requireUsableLockedLibApp(
  template: TemplateSource,
  files: ReturnType<typeof templateFiles>,
) {
  const decoder = new TextDecoder();

  const readFileOf = (path: string) => {
    const file = files.find((entry) => entry.path === path);

    return file && decoder.decode(file.data);
  };

  const packageManager = await detectPackageManagerOfFiles(readFileOf);

  const version = await lockedVersion(packageManager, readFileOf, LIB_APP);

  if (version && isLibAppTooOld(version)) {
    throw new CommandError({
      code: "template-incompatible",
      hint: `The template must be updated to ${LIB_APP} ${MINIMUM_LIB_APP_VERSION} or later. Pick another template, or report it at https://github.com/${template.repository}/issues.`,
      message: `The ${template.name} template's ${packageManager.name} lock file pins ${LIB_APP} ${version}, and this plugin needs ${MINIMUM_LIB_APP_VERSION} or later.`,
    });
  }
}

/**
 * Sets the display name and the id of the app in its config file, keeping the rest of the file.
 * @returns Whether it could edit the file, which needs a default export of an object literal, or of `defineConfig` with one.
 */
export async function renameApp(root: string, name: string) {
  const file = findAppConfigFile(root);

  if (!file) {
    return false;
  }

  const path = join(root, file);

  try {
    const module = parseModule(await readFile(path, "utf-8"));

    const { metadata } = getDefaultExportOptions(module);

    metadata.displayName = name;
    metadata.id = appId(name);

    const { code } = generateCode(module);

    await writeFile(path, code.endsWith("\n") ? code : `${code}\n`);

    return true;
  } catch {
    return false;
  }
}
