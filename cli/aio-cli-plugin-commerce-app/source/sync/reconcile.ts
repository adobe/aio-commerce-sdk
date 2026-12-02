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

import { parseDocument } from "yaml";

import {
  APP_CONFIG_PATH,
  extensionIncludes,
  INSTALL_YAML_PATH,
  reconcileAppConfig,
  reconcileInstallYaml,
} from "#sync/app-config";
import { editJson, editYaml } from "#sync/documents";
import { EXT_CONFIG_OPTIONS, reconcileExtConfig } from "#sync/ext-config";
import { PACKAGE_JSON_PATH, reconcilePackageJson } from "#sync/package-json";
import { reconcileWebpack } from "#sync/webpack";

import type {
  PackageNeeds,
  ProjectDescription,
  Scaffold,
} from "@adobe/aio-commerce-lib-app/project";
import type { ProjectFiles } from "#project/files";
import type { ProjectPackageManager } from "#project/package-manager";

/** What the reconciliation leaves for the caller. */
export type Reconciliation = Awaited<ReturnType<typeof reconcileProject>>;

/**
 * Creates the files of a scaffold that don't exist, unless one of its `unlessExists` paths does.
 * @returns What the package needs, when it created a file.
 */
async function applyScaffold(files: ProjectFiles, scaffold: Scaffold) {
  const guards = await Promise.all(
    (scaffold.unlessExists ?? []).map(async (path) => await files.exists(path)),
  );

  if (guards.some(Boolean)) {
    return;
  }

  let created = false;

  for (const [path, content] of Object.entries(scaffold.files)) {
    // biome-ignore lint/performance/noAwaitInLoops: reads are cached, and the order of the created files is the order of the changes.
    if (!(await files.exists(path))) {
      await files.write(path, content, { format: true });

      created = true;
    }
  }

  return created ? scaffold.package : undefined;
}

/**
 * Moves the project's files to what the description declares, in memory. Nothing outside the
 * description is removed, except what it names as obsolete.
 *
 * @param scope - The extension point to reconcile, as a hook runs it. The shared files, and the
 * extension points that `app.config.yaml` didn't list yet, are reconciled whatever the scope.
 */
export async function reconcileProject(
  files: ProjectFiles,
  description: ProjectDescription,
  options: { packageManager: ProjectPackageManager; scope?: string },
) {
  for (const [path, content] of Object.entries(description.files.generated)) {
    // biome-ignore lint/performance/noAwaitInLoops: reads are cached, and the order of the writes is the order of the changes.
    await files.write(path, content);
  }

  for (const path of description.files.obsolete) {
    // biome-ignore lint/performance/noAwaitInLoops: reads are cached.
    await files.delete(path);
  }

  const packageNeeds: PackageNeeds[] = [description.package];

  for (const scaffold of description.files.scaffolds) {
    // biome-ignore lint/performance/noAwaitInLoops: a scaffold may create a file the next one checks.
    const needs = await applyScaffold(files, scaffold);

    if (needs) {
      packageNeeds.push(needs);
    }
  }

  const { extensions, obsoleteHookCommands } = description;

  let appConfig: ReturnType<typeof reconcileAppConfig> = {
    added: [],
    reordered: false,
  };

  await editYaml(files, APP_CONFIG_PATH, (doc) => {
    appConfig = reconcileAppConfig(doc, extensions, obsoleteHookCommands);
  });

  const { added } = appConfig;

  await editYaml(files, INSTALL_YAML_PATH, (doc) => {
    reconcileInstallYaml(doc, extensions);
  });

  const appConfigDoc = parseDocument((await files.read(APP_CONFIG_PATH)) ?? "");

  const inScope = (id: string) =>
    options.scope === undefined || id === options.scope || added.includes(id);

  for (const { id, include } of extensionIncludes(appConfigDoc)) {
    if (include === undefined) {
      continue;
    }

    const needs = extensions.find(
      (extension) => extension.extensionPointId === id && inScope(id),
    );

    // biome-ignore lint/performance/noAwaitInLoops: two extension points may include the same file.
    await editYaml(
      files,
      include,
      (doc) => {
        reconcileExtConfig(doc, include, needs, obsoleteHookCommands);
      },
      EXT_CONFIG_OPTIONS,
    );
  }

  const webpack = await reconcileWebpack(files, description.typeScriptActions);

  if (webpack.package) {
    packageNeeds.push(webpack.package);
  }

  await editJson(files, PACKAGE_JSON_PATH, (pkg) => {
    reconcilePackageJson(pkg, packageNeeds, options.packageManager.name);
  });

  return {
    packageNeeds,
    reorderedExtensions: appConfig.reordered,
    webpack: webpack.webpack,
  };
}
