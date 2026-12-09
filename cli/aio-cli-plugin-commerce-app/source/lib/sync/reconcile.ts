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

import {
  readEncryptionKey,
  validateEncryptionKey,
  writeNewEncryptionKey,
} from "#lib/encryption";
import { APP_CONFIG_PATH, formatNewFile } from "#lib/files";
import { installPackages } from "#lib/packages";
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

/** How the receipt of a sync names each kind of change of a file, in the order it lists them. */
const FILE_CHANGE_VERBS = [
  ["created", "Created"],
  ["updated", "Updated"],
  ["deleted", "Removed"],
] as const;

/** The most files or packages the receipt of a sync lists in one group. */
const LIST_LIMIT = 5;

/**
 * Counts items with a noun, in the plural unless there is one, such as `3 files`.
 *
 * @param items - The items.
 * @param noun - The noun for one item.
 */
function countItems(items: readonly unknown[], noun: string) {
  return `${items.length} ${noun}${items.length === 1 ? "" : "s"}`;
}

/** What {@link syncProject} changed. */
export type SyncResult = AsyncReturnType<typeof syncProject>;

/**
 * The value a hook variable needs, as a list of hooks: lib-app's list when the project doesn't set
 * the variable, else the project's list with the hooks it lacks added at the end.
 *
 * @param current - The project's value, if it sets one.
 * @param needed - The comma-separated hooks lib-app needs in the variable.
 *
 * @returns The value, or `undefined` when the project's value lists every hook already.
 */
function addMissingHooks(current: string | undefined, needed: string) {
  if (current === undefined) {
    return needed;
  }

  const hooks = current
    .split(",")
    .map((hook) => hook.trim())
    .filter((hook) => hook !== "");
  const missing = needed.split(",").filter((hook) => !hooks.includes(hook));

  return missing.length === 0 ? undefined : [...hooks, ...missing].join(",");
}

/**
 * Works out what a sync would change in the project, without changing anything: the files, the
 * packages to install, the variables the hooks need and whether the encryption key is missing.
 *
 * @param root - The project root.
 * @param description - What the project needs, from its lib-app.
 * @param options - `scope` and `diagnostics`, as {@link reconcileProject} takes them. With a
 * `scope`, it adds no variables, since a hook runs inside a build that read them before it started.
 *
 * @throws A {@link CommandError} If a project file can't be read or can't take what the project
 * needs, or the existing encryption key is invalid.
 */
export async function planSync(
  root: string,
  description: ProjectDescription,
  options: { diagnostics?: Diagnostics; scope?: string } = {},
) {
  const reconciliation = await reconcileProject(root, description, options);
  const changes = reconciliation.changes.map(({ kind, path }) => ({
    change: Object.hasOwn(description.files.generated, path)
      ? ("generated" as const)
      : kind,
    path,
  }));

  const variables: Record<string, string> = {};
  const updatedVariables: string[] = [];

  if (options.scope === undefined) {
    const current = await readDotEnv(root);

    for (const [name, needed] of Object.entries(description.env)) {
      const value = addMissingHooks(current[name], needed);

      if (value === undefined) {
        continue;
      }

      variables[name] = value;

      if (current[name] !== undefined) {
        updatedVariables.push(name);
      }
    }
  }

  const missingPackages = await findMissingPackages(
    root,
    getNeededPackageNames(reconciliation.packageNeeds),
  );

  const existingKey = description.after.encryptionKey
    ? await readEncryptionKey(root)
    : undefined;

  if (existingKey) {
    await validateEncryptionKey(existingKey.key, root);
  }

  return {
    ...reconciliation,
    changes,
    missingPackages,
    needsEncryptionKey:
      description.after.encryptionKey && existingKey === undefined,
    updatedVariables,
    variables,
  };
}

/**
 * Updates the project with what its app config needs, with the project's own lib-app: writes the
 * files and, unless `scope` names an extension point, the variables the hooks need, installs the
 * packages the files declare and runs the work that follows. It prints its progress, the installed
 * packages and its warnings; {@link describeSync} describes the rest of what it changed.
 *
 * @param root - The project root.
 * @param description - What the project needs, from its lib-app.
 * @param options - `output` is the command's output, where it prints for people and shows the
 * install, `scope` the extension point a hook runs for, as in {@link reconcileProject}, and
 * `diagnostics` the command's, which log the package manager's commands.
 *
 * @returns The changed files, the installed packages, the variables it set, which of them the
 * project set already, and whether it added a new encryption key.
 * @throws A {@link CommandError} If a project file can't take what the project needs, the existing
 * encryption key is invalid, the install fails or the app config can't be bundled.
 */
export async function syncProject(
  root: string,
  description: ProjectDescription,
  options: { diagnostics?: Diagnostics; output: Output; scope?: string },
) {
  const { diagnostics, output, scope } = options;
  const { log } = output;
  const plan = await planSync(root, description, { diagnostics, scope });

  await plan.files.commit();

  if (plan.reorderedExtensions) {
    log.warn(
      `The extension points in ${APP_CONFIG_PATH} were reordered to ensure an upgrade works reliably. This is a one-off change.`,
    );
  }

  if (plan.webpack.status === "missing") {
    const { message, remediation } = describeMissingTypeScriptRule(
      plan.webpack.path,
    );
    log.warn(`${message} Sync never edits it.\n${remediation}`);
  }

  const variables = await writeDotEnv(root, plan.variables);

  if (plan.missingPackages.length > 0) {
    await installPackages(
      root,
      plan.missingPackages,
      async (packageManager, installOptions) =>
        await packageManager.install(installOptions),
      output,
      { diagnostics },
    );
  }

  const { bundleAppConfig: bundle } = description.after;

  if (bundle) {
    await bundleAppConfig(root, bundle);
  }

  if (plan.needsEncryptionKey) {
    await writeNewEncryptionKey(root, log);
  }

  return {
    changes: plan.changes,
    installed: plan.missingPackages,
    newEncryptionKey: plan.needsEncryptionKey,
    updatedVariables: variables.filter((name) =>
      plan.updatedVariables.includes(name),
    ),
    variables,
  };
}

/**
 * Describes for people what a sync changed besides the packages it installed, which it printed
 * already: the files by kind of change, with the generated files only counted, and the variables the
 * hooks need, each list cut after a few items.
 *
 * @param result - What {@link syncProject} returns.
 * @param more - Other changes of the same run, one line each.
 *
 * @returns The receipt, or `undefined` when none of that changed.
 */
export function describeSync(
  { changes, updatedVariables, variables }: SyncResult,
  more: readonly string[] = [],
) {
  const byKind = Object.groupBy(changes, ({ change }) => change);
  const lines: string[] = [];

  for (const [kind, verb] of FILE_CHANGE_VERBS) {
    const files = byKind[kind];

    if (files) {
      lines.push(
        `${verb} ${countItems(files, "file")}\n${formatList(
          files.map(({ path }) => path),
          { limit: LIST_LIMIT },
        )}`,
      );
    }
  }

  if (byKind.generated) {
    lines.push(
      `Regenerated ${countItems(byKind.generated, "file")} in .generated`,
    );
  }

  const addedVariables = variables.filter(
    (name) => !updatedVariables.includes(name),
  );

  if (addedVariables.length > 0) {
    lines.push(
      `Added ${countItems(addedVariables, "variable")} the hooks need\n${formatList(addedVariables, { limit: LIST_LIMIT })}`,
    );
  }

  if (updatedVariables.length > 0) {
    lines.push(
      `Set ${countItems(updatedVariables, "variable")} the hooks need\n${formatList(updatedVariables, { limit: LIST_LIMIT })}`,
    );
  }

  lines.push(...more);

  return lines.length === 0
    ? undefined
    : ["Synced the app project with app.commerce.config", ...lines].join("\n");
}
