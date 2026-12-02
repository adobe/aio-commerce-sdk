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

import { CommandError } from "#base/error";
import { formatTree, value } from "#output/style";
import {
  ENCRYPTION_KEY_ENV_VAR,
  ensureEncryptionKey,
} from "#project/encryption-key";
import { readPackageJson } from "#project/files";
import { describeProject } from "#project/lib-app";
import { installPackages } from "#project/package-manager";
import {
  APP_CONFIG_PATH,
  INSTALL_YAML_PATH,
  reconcileAppConfig,
  reconcileInstallYaml,
} from "#sync/app-config";
import { EXT_CONFIG_OPTIONS, reconcileExtConfig } from "#sync/ext-config";
import { ProjectFiles, writeChanges } from "#sync/files";
import {
  neededPackageNames,
  PACKAGE_JSON_PATH,
  reconcilePackageJson,
} from "#sync/package-json";
import { reconcileWebpack, TYPESCRIPT_WEBPACK_CONFIG } from "#sync/webpack";

import type {
  AfterSync,
  PackageNeeds,
  ProjectDescription,
  Scaffold,
} from "@adobe/aio-commerce-lib-app/project";
import type { Log } from "#output/log";
import type { FileChange } from "#sync/files";

/** What the project needs for the TypeScript rule of {@link TYPESCRIPT_WEBPACK_CONFIG}: its loader. */
const TYPESCRIPT_LOADER_PACKAGE: PackageNeeds = {
  devDependencies: { "ts-loader": "^9.6.2" },
};

/** What {@link reconcileProject} works out for a project. */
export type Reconciliation = Awaited<ReturnType<typeof reconcileProject>>;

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
      await files.write(path, content, { format: true });
      created = true;
    }
  }

  return created ? scaffold.package : undefined;
}

/**
 * Works out, in memory, what the project's files must become for what the description declares.
 * It writes nothing. Nothing outside the description is removed, except what it names as obsolete.
 *
 * @param root - The project root.
 * @param description - What the project needs, from its lib-app.
 * @param options.scope - The extension point to reconcile, as a hook runs it. The shared files, and the
 * extension points that `app.config.yaml` didn't list yet, are reconciled whatever the scope.
 * @returns The changed files, the project's package manager, the packages the project needs,
 * whether the extension points were reordered, and how the webpack build compiles TypeScript actions.
 * @throws A {@link CommandError} If a project file can't be read or can't take what the project needs.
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

  const inScope = (id: string) =>
    options.scope === undefined || id === options.scope || added.includes(id);

  for (const { id, include } of includes) {
    if (include === undefined) {
      continue;
    }

    const needs = extensions.find(
      (extension) => extension.extensionPointId === id && inScope(id),
    );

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

  await files.editJson(PACKAGE_JSON_PATH, (pkg) => {
    reconcilePackageJson(pkg, packageNeeds, packageManager);
  });

  return {
    changes: files.changes(),
    packageManager,
    packageNeeds,
    reorderedExtensions: reordered,
    webpack,
  };
}

/** The packages that `needs` names and the project doesn't resolve at the range `package.json` declares. */
async function findMissingPackages(root: string, needs: PackageNeeds[]) {
  const pkg = await readPackageJson(root);
  const declared = { ...pkg?.devDependencies, ...pkg?.dependencies };

  const { incompatible, missing } = await getPackageDependencyInstallPlan(
    neededPackageNames(needs).map((name) => ({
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

/** Prints the changes for people, with the headlines the deprecated lib-app binary printed. */
function reportChanges(
  { changes, reorderedExtensions, webpack }: Reconciliation,
  generated: Record<string, string>,
  log: Log,
) {
  if (reorderedExtensions) {
    log.warn(
      `The extension points in ${APP_CONFIG_PATH} were reordered to ensure an upgrade works reliably. This is a one-off change.`,
    );
  }

  const groups = Object.groupBy(changes, (change) =>
    changeKind(change, generated),
  );

  const reports = [
    ["Generated", "file(s)", groups.generated],
    ["Created", "file(s)", groups.created],
    ["Updated", "file(s)", groups.updated],
    ["Removed", "stale file(s)", groups.deleted],
  ] as const;

  for (const [verb, noun, group = []] of reports) {
    if (group.length > 0) {
      const paths = group.map(({ path }) => path);
      log.success(`${verb} ${paths.length} ${noun}\n${formatTree(paths)}`);
    }
  }

  if (webpack.status === "missing") {
    log.warn(
      `${webpack.path} has no rule that compiles TypeScript actions that sync can find, and sync never edits it. Make sure it compiles .ts files, as this config does:\n\n${TYPESCRIPT_WEBPACK_CONFIG.trimEnd()}`,
    );
  }
}

/**
 * Updates the project with what its app config needs, with the project's own lib-app: writes the
 * files, installs the packages they declare and runs the work that follows.
 *
 * @param root - The project root.
 * @param options.scope - The extension point a hook runs for. See {@link reconcileProject}.
 * @param options.log - Where it prints each step for people.
 * @returns The changed files, the project's description, and how the webpack build compiles
 * TypeScript actions.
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
    await installPackages(
      root,
      reconciliation.packageManager,
      missing,
      getProjectInstallCommand(reconciliation.packageManager),
      log,
    );
  }

  const { bundleAppConfig: bundle, encryptionKey } = description.after;

  if (bundle) {
    await bundleAppConfig(root, bundle);
  }

  if (encryptionKey && (await ensureEncryptionKey(root))) {
    log.success(`Added a new ${value(ENCRYPTION_KEY_ENV_VAR)} to .env`);
  }

  return {
    changes: reconciliation.changes,
    description,
    webpack: reconciliation.webpack,
  };
}
