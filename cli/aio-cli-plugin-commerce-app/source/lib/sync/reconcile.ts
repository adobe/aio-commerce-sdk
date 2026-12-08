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

import { join } from "node:path";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import {
  findMissingPackages,
  getPackageManager,
  ProjectDraft,
  readDotEnv,
  writeDotEnv,
} from "@adobe/aio-cli-lib-commerce/project";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { build } from "esbuild";

import { ensureEncryptionKey } from "#lib/encryption";
import { APP_CONFIG_PATH, formatNewFile } from "#lib/files";
import { installPackages } from "#lib/packages";
import { describeProject } from "#lib/project";
import {
  INSTALL_YAML_PATH,
  reconcileAppConfig,
  reconcileInstallYaml,
} from "#lib/sync/app-config";
import { reconcileExtConfig } from "#lib/sync/ext-config";
import {
  getNeededPackageNames,
  reconcilePackageJson,
} from "#lib/sync/package-json";
import {
  describeMissingTypeScriptRule,
  reconcileWebpack,
  TYPESCRIPT_LOADER_PACKAGE,
} from "#lib/sync/webpack";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import type {
  AfterSync,
  PackageNeeds,
  ProjectDescription,
  Scaffold,
} from "@adobe/aio-commerce-lib-app/project";
import type { AsyncReturnType } from "type-fest";

/** What {@link reconcileProject} works out for a project. */
export type Reconciliation = AsyncReturnType<typeof reconcileProject>;

/**
 * Creates the files of a scaffold that don't exist, unless one of its `unlessExists` paths does.
 *
 * @returns What the package needs, when it created a file.
 */
async function applyScaffold(files: ProjectDraft, scaffold: Scaffold) {
  for (const path of scaffold.unlessExists ?? []) {
    if ((await files.read(path)) !== undefined) {
      return;
    }
  }

  let created = false;

  for (const [path, content] of Object.entries(scaffold.files)) {
    if ((await files.read(path)) === undefined) {
      await files.write(
        path,
        await formatNewFile(join(files.root, path), content),
      );
      created = true;
    }
  }

  return created ? scaffold.package : undefined;
}

/**
 * Works out, in memory, what the project's files must become for what the description declares. It
 * writes nothing; `commit()` on the returned `files` writes the changes. Nothing outside the
 * description is removed, except what it names as obsolete.
 *
 * @param root - The project root.
 * @param description - What the project needs, from its lib-app.
 * @param options - `scope` is the extension point to reconcile, as a hook runs it. The shared
 * files, and the extension points that `app.config.yaml` didn't list yet, are reconciled whatever
 * the scope. `diagnostics` are the command's, which log the package manager.
 *
 * @throws A {@link CommandError} If a project file can't be read or can't take what the project
 * needs.
 */
export async function reconcileProject(
  root: string,
  description: ProjectDescription,
  options: { diagnostics?: Diagnostics; scope?: string } = {},
) {
  const files = new ProjectDraft(root);
  const packageManager = await getPackageManager(root, {
    diagnostics: options.diagnostics,
  });

  for (const [path, content] of Object.entries(description.files.generated)) {
    await files.write(path, content);
  }

  for (const path of description.files.obsolete) {
    await files.delete(path);
  }

  const packageNeeds: PackageNeeds[] = [description.package];

  for (const scaffold of description.files.scaffolds) {
    const needs = await applyScaffold(files, scaffold);

    if (needs) {
      packageNeeds.push(needs);
    }
  }

  const { extensions } = description;
  const { added, includes, reordered } = await files.editYaml(
    APP_CONFIG_PATH,
    (doc) => reconcileAppConfig(doc, extensions),
  );

  await files.editYaml(INSTALL_YAML_PATH, (doc) => {
    reconcileInstallYaml(doc, extensions);
  });

  for (const { id, include } of includes) {
    const needs =
      options.scope === undefined || id === options.scope || added.includes(id)
        ? extensions.find((extension) => extension.extensionPointId === id)
        : undefined;

    if (include === undefined || needs === undefined) {
      continue;
    }

    await files.editYaml(include, (doc) => {
      reconcileExtConfig(doc, include, needs);
    });
  }

  const webpack = await reconcileWebpack(files, description.typeScriptActions);

  if (webpack.status === "created") {
    packageNeeds.push(TYPESCRIPT_LOADER_PACKAGE);
  }

  await files.editPackageJson((pkg) => {
    reconcilePackageJson(pkg, packageNeeds, packageManager);
  });

  return {
    changes: files.changes(),
    files,
    packageNeeds,
    reorderedExtensions: reordered,
    webpack,
  };
}

/** Bundles the TypeScript app config into the module the generated actions import. */
async function bundleAppConfig(
  root: string,
  { entry, outfile }: NonNullable<AfterSync["bundleAppConfig"]>,
) {
  try {
    await build({
      absWorkingDir: root,
      bundle: true,
      entryPoints: [entry],
      format: "esm",
      logLevel: "silent",
      outfile,
      packages: "external",
      platform: "node",
      target: "node22",
    });
  } catch (error) {
    throw new CommandError(
      {
        code: "bundle-failed",
        hint: `Fix ${entry} so it compiles, then run the command again.`,
        message: `${entry} can't be bundled into ${outfile}. ${stringifyError(error)}`,
      },
      { cause: error },
    );
  }
}

/** How sync reports each kind of change, in the order it prints them: a verb and a noun. */
const CHANGE_REPORTS = [
  ["generated", "Generated", "file"],
  ["created", "Created", "file"],
  ["updated", "Updated", "file"],
  ["deleted", "Removed", "stale file"],
] as const;

/**
 * Prints for people whether the extension points were reordered, the changed files by kind, and
 * a webpack config without the TypeScript rule.
 */
function reportChanges(
  { changes, reorderedExtensions, webpack }: Reconciliation,
  generatedFiles: Record<string, string>,
  log: Output["log"],
) {
  if (reorderedExtensions) {
    log.warn(
      `The extension points in ${APP_CONFIG_PATH} were reordered to ensure an upgrade works reliably. This is a one-off change.`,
    );
  }

  const byKind = Object.groupBy(changes, ({ kind, path }) =>
    Object.hasOwn(generatedFiles, path) ? "generated" : kind,
  );

  for (const [kind, verb, noun] of CHANGE_REPORTS) {
    const files = byKind[kind];

    if (files) {
      log.success(
        `${verb} ${files.length} ${noun}${files.length === 1 ? "" : "s"}\n${formatList(files.map(({ path }) => path))}`,
      );
    }
  }

  if (webpack.status === "missing") {
    const { message, remediation } = describeMissingTypeScriptRule(
      webpack.path,
    );
    log.warn(`${message} Sync never edits it.\n${remediation}`);
  }
}

/**
 * Sets each variable the hooks need that the project's dot-env file doesn't set yet, and says so.
 *
 * @param root - The project root.
 * @param env - The variables and their values.
 * @param log - Where it prints the variables it added.
 */
async function addHookVariables(
  root: string,
  env: Record<string, string>,
  log: Output["log"],
) {
  const current = await readDotEnv(root);
  const added = await writeDotEnv(
    root,
    Object.fromEntries(
      Object.entries(env).filter(([name]) => current[name] === undefined),
    ),
  );

  if (added.length > 0) {
    log.success(
      `Added ${added.length} variable${added.length === 1 ? "" : "s"} the hooks need\n${formatList(added)}`,
    );
  }
}

/**
 * Updates the project with what its app config needs, with the project's own lib-app: writes the
 * files and, unless `scope` names an extension point, the variables the hooks need, installs the
 * packages the files declare and runs the work that follows.
 *
 * @param root - The project root.
 * @param options - `log` is where it prints each step for people, `scope` the extension point a
 * hook runs for, as in {@link reconcileProject}, and `diagnostics` the command's, which log the
 * package manager's commands.
 *
 * @returns The changed files and the project's description.
 */
export async function syncProject(
  root: string,
  options: { diagnostics?: Diagnostics; log: Output["log"]; scope?: string },
) {
  const { diagnostics, log, scope } = options;
  const description = await describeProject(root);
  const reconciliation = await reconcileProject(root, description, {
    diagnostics,
    scope,
  });

  await reconciliation.files.commit();
  reportChanges(reconciliation, description.files.generated, log);

  // A hook runs inside a build, which read the hook variables before it started.
  if (scope === undefined) {
    await addHookVariables(root, description.env, log);
  }

  const missing = await findMissingPackages(
    root,
    getNeededPackageNames(reconciliation.packageNeeds),
  );

  if (missing.length > 0) {
    await installPackages(
      root,
      missing,
      async (packageManager) => await packageManager.install(),
      log,
      diagnostics,
    );
  }

  const { bundleAppConfig: bundle, encryptionKey } = description.after;

  if (bundle) {
    await bundleAppConfig(root, bundle);
  }

  if (encryptionKey) {
    await ensureEncryptionKey(root, log);
  }

  return { changes: reconciliation.changes, description };
}
