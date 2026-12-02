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

import {
  APP_CONFIG_PATH,
  INSTALL_YAML_PATH,
  reconcileAppConfig,
  reconcileInstallYaml,
} from "#sync/app-config";
import { editJson, editYaml } from "#sync/documents";
import { EXT_CONFIG_OPTIONS, reconcileExtConfig } from "#sync/ext-config";
import { PACKAGE_JSON_PATH, reconcilePackageJson } from "#sync/package-json";
import { reconcileWebpack, TYPESCRIPT_LOADER_PACKAGE } from "#sync/webpack";

import type {
  PackageNeeds,
  ProjectDescription,
  Scaffold,
} from "@adobe/aio-commerce-lib-app/project";
import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import type { ProjectFiles } from "#project/files";

/** What {@link reconcileProject} leaves for the caller. */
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
 * Updates the project's files in memory with what the description declares. Nothing outside the
 * description is removed, except what it names as obsolete.
 *
 * @param files - The project's files.
 * @param description - What the project needs, from its lib-app.
 * @param options.packageManager - The project's package manager, for the scripts.
 * @param options.scope - The extension point to reconcile, as a hook runs it. The shared files, and the
 * extension points that `app.config.yaml` didn't list yet, are reconciled whatever the scope.
 * @returns The packages the project needs, whether the extension points were reordered, and how
 * the webpack build compiles TypeScript actions.
 */
export async function reconcileProject(
  files: ProjectFiles,
  description: ProjectDescription,
  options: { packageManager: PackageManager; scope?: string },
) {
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
  const { added, includes, reordered } = await editYaml(
    files,
    APP_CONFIG_PATH,
    (doc) => reconcileAppConfig(doc, extensions, obsoleteHookCommands),
  );

  await editYaml(files, INSTALL_YAML_PATH, (doc) => {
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

  if (webpack.status === "created") {
    packageNeeds.push(TYPESCRIPT_LOADER_PACKAGE);
  }

  await editJson(files, PACKAGE_JSON_PATH, (pkg) => {
    reconcilePackageJson(pkg, packageNeeds, options.packageManager);
  });

  return { packageNeeds, reorderedExtensions: reordered, webpack };
}
