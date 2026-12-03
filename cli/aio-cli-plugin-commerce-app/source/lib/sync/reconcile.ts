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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import {
  detectPackageManager,
  getPackageDependencyInstallPlan,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { build } from "esbuild";

import { ENCRYPTION_KEY_ENV_VAR, ensureEncryptionKey } from "#lib/encryption";
import { CommandError } from "#lib/errors";
import {
  APP_CONFIG_PATH,
  ProjectFiles,
  readProjectPackageJson,
  writeChanges,
} from "#lib/files";
import { formatTree, value } from "#lib/output/style";
import { installPackages } from "#lib/packages";
import { describeProject } from "#lib/project";
import {
  INSTALL_YAML_PATH,
  reconcileAppConfig,
  reconcileInstallYaml,
} from "#lib/sync/app-config";
import { EXT_CONFIG_OPTIONS, reconcileExtConfig } from "#lib/sync/ext-config";
import {
  getNeededPackageNames,
  reconcilePackageJson,
} from "#lib/sync/package-json";
import {
  describeMissingTypeScriptRule,
  reconcileWebpack,
  TYPESCRIPT_LOADER_PACKAGE,
} from "#lib/sync/webpack";

import type {
  AfterSync,
  PackageNeeds,
  ProjectDescription,
  Scaffold,
} from "@adobe/aio-commerce-lib-app/project";
import type { AsyncReturnType } from "type-fest";
import type { FileChange } from "#lib/files";
import type { Log } from "#lib/output/log";

/** What {@link reconcileProject} works out for a project. */
export type Reconciliation = AsyncReturnType<typeof reconcileProject>;

/**
 * Creates the files of a scaffold that don't exist, unless one of its `unlessExists` paths does.
 *
 * @returns What the package needs, when it created a file.
 */
async function applyScaffold(files: ProjectFiles, scaffold: Scaffold) {
  for (const path of scaffold.unlessExists ?? []) {
    if (await files.exists(path)) {
      return;
    }
  }

  let created = false;

  for (const [path, content] of Object.entries(scaffold.files)) {
    if (!(await files.exists(path))) {
      await files.writeFormatted(path, content);
      created = true;
    }
  }

  return created ? scaffold.package : undefined;
}

/**
 * Works out, in memory, what the project's files must become for what the description declares. It
 * writes nothing. Nothing outside the description is removed, except what it names as obsolete.
 *
 * @param root - The project root.
 * @param description - What the project needs, from its lib-app.
 * @param options - `scope` is the extension point to reconcile, as a hook runs it. The shared
 * files, and the extension points that `app.config.yaml` didn't list yet, are reconciled whatever
 * the scope.
 * @throws A {@link CommandError} If a project file can't be read or can't take what the project
 * needs.
 */
export async function reconcileProject(
  root: string,
  description: ProjectDescription,
  options: { scope?: string } = {},
) {
  const files = new ProjectFiles(root);
  const packageManager = await detectPackageManager(root);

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

  const { extensions, obsoleteHookCommands } = description;
  const { added, includes, reordered } = await files.editYaml(
    APP_CONFIG_PATH,
    (doc) => reconcileAppConfig(doc, extensions, obsoleteHookCommands),
  );

  await files.editYaml(INSTALL_YAML_PATH, (doc) => {
    reconcileInstallYaml(doc, extensions);
  });

  for (const { id, include } of includes) {
    if (include === undefined) {
      continue;
    }

    const needs =
      options.scope === undefined || id === options.scope || added.includes(id)
        ? extensions.find((extension) => extension.extensionPointId === id)
        : undefined;

    await files.editYaml(
      include,
      (doc) => {
        reconcileExtConfig(doc, include, needs, obsoleteHookCommands);
      },
      EXT_CONFIG_OPTIONS,
    );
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
    packageNeeds,
    reorderedExtensions: reordered,
    webpack,
  };
}

/**
 * The packages that `needs` names and the project doesn't resolve at the range `package.json`
 * declares.
 */
async function findMissingPackages(root: string, needs: PackageNeeds[]) {
  const pkg = await readProjectPackageJson(root);
  const declared = { ...pkg?.devDependencies, ...pkg?.dependencies };

  const { incompatible, missing } = await getPackageDependencyInstallPlan(
    getNeededPackageNames(needs).map((name) => ({
      name,
      version: declared[name] ?? "*",
    })),
    root,
  );

  return [...missing, ...incompatible].map(({ name }) => name);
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

/** How sync reports a change: a generated file, or a file it created, deleted or updated. */
function changeKind(
  { after, before, path }: FileChange,
  generated: Record<string, string>,
) {
  if (Object.hasOwn(generated, path)) {
    return "generated";
  }

  if (before === undefined) {
    return "created";
  }

  return after === undefined ? "deleted" : "updated";
}

/** How sync reports each kind of change, in the order it prints them: a verb and a noun. */
const CHANGE_REPORTS = [
  ["generated", "Generated", "file(s)"],
  ["created", "Created", "file(s)"],
  ["updated", "Updated", "file(s)"],
  ["deleted", "Removed", "stale file(s)"],
] as const;

/**
 * Prints for people whether the extension points were reordered, the changed files by kind, and
 * a webpack config without the TypeScript rule.
 */
function reportChanges(
  { changes, reorderedExtensions, webpack }: Reconciliation,
  generatedFiles: Record<string, string>,
  log: Log,
) {
  if (reorderedExtensions) {
    log.warn(
      `The extension points in ${APP_CONFIG_PATH} were reordered to ensure an upgrade works reliably. This is a one-off change.`,
    );
  }

  const byKind = Object.groupBy(changes, (change) =>
    changeKind(change, generatedFiles),
  );

  for (const [kind, verb, noun] of CHANGE_REPORTS) {
    const files = byKind[kind];

    if (files) {
      log.success(
        `${verb} ${files.length} ${noun}\n${formatTree(files.map(({ path }) => path))}`,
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
 * Updates the project with what its app config needs, with the project's own lib-app: writes the
 * files, installs the packages they declare and runs the work that follows.
 *
 * @param root - The project root.
 * @param options - `log` is where it prints each step for people, and `scope` the extension point a
 * hook runs for, as in {@link reconcileProject}.
 * @returns The changed files and the project's description.
 */
export async function syncProject(
  root: string,
  options: { log: Log; scope?: string },
) {
  const { log, scope } = options;
  const description = await describeProject(root);
  const reconciliation = await reconcileProject(root, description, { scope });

  await writeChanges(root, reconciliation.changes);
  reportChanges(reconciliation, description.files.generated, log);

  const missing = await findMissingPackages(root, reconciliation.packageNeeds);

  if (missing.length > 0) {
    await installPackages(root, missing, getProjectInstallCommand, log);
  }

  const { bundleAppConfig: bundle, encryptionKey } = description.after;

  if (bundle) {
    await bundleAppConfig(root, bundle);
  }

  if (encryptionKey && (await ensureEncryptionKey(root))) {
    log.success(`Added a new ${value(ENCRYPTION_KEY_ENV_VAR)} to .env`);
  }

  return { changes: reconciliation.changes, description };
}
