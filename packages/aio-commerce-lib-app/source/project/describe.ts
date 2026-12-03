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

/// <reference path="../build-variables.d.ts" />

import { isTypeScriptConfig } from "#config/lib/parser";
import { hasBackendUiV2Components } from "#config/schema/admin-ui";
import { hasBusinessConfigSchema } from "#config/schema/business-configuration";

import { describeAppConfigFiles } from "./app-config";
import {
  describeBackendUiExtension,
  describeConfigurationExtension,
  describeExtensibilityExtension,
  OBSOLETE_HOOK_COMMANDS,
} from "./extensions";
import { APP_CONFIG_IMPORT_ALIAS, RUNTIME_APP_CONFIG_PATH } from "./paths";
import { findActionReferences } from "./references";
import { TYPESCRIPT_PACKAGE, TYPESCRIPT_SCAFFOLD } from "./typescript";
import { describeWebSrcScaffolds, WEB_SRC_IMPORT_ALIAS } from "./web-src";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";
import type { ConfigSource, PackageNeeds, ProjectDescription } from "./types";

/**
 * Describes what a project needs to work with this version of lib-app: the files lib-app owns, the
 * extension points and their `ext.config.yaml` entries, and what `package.json` needs. The result
 * depends only on the arguments.
 *
 * @param config - The validated app config.
 * @param source - Where the app config comes from.
 *
 * @example
 * ```ts
 * import { hasNamedCommerceAppConfigExports, parseCommerceAppConfig } from "@adobe/aio-commerce-lib-app/config";
 * import { describeProject } from "@adobe/aio-commerce-lib-app/project";
 *
 * const description = describeProject(await parseCommerceAppConfig(root), {
 *   path: "app.commerce.config.ts",
 *   hasNamedExports: await hasNamedCommerceAppConfigExports(root),
 * });
 * ```
 */
export function describeProject(
  config: CommerceAppConfigOutputModel,
  source: ConfigSource,
): ProjectDescription {
  const typeScript = isTypeScriptConfig(source.path);
  const businessConfigSchema = hasBusinessConfigSchema(config);
  const backendUi = hasBackendUiV2Components(config)
    ? describeBackendUiExtension(config.adminUi)
    : undefined;
  const web = backendUi?.web !== undefined;
  const encryptionKey =
    businessConfigSchema &&
    config.businessConfig.schema.some((field) => field.type === "password");
  const appConfig = describeAppConfigFiles(config, source);
  const configuration = businessConfigSchema
    ? describeConfigurationExtension()
    : undefined;
  const extensibility = describeExtensibilityExtension(config, encryptionKey);

  const extensions = [
    backendUi,
    configuration?.extension,
    extensibility.extension,
  ].filter((extension) => extension !== undefined);
  const generated = {
    ...appConfig.generated,
    ...configuration?.files,
    ...extensibility.files,
  };
  const scaffolds = [
    ...(typeScript ? [TYPESCRIPT_SCAFFOLD] : []),
    ...(web
      ? describeWebSrcScaffolds(config.metadata.displayName, typeScript)
      : []),
  ];
  const packageNeeds: PackageNeeds = {
    ...(typeScript && TYPESCRIPT_PACKAGE),
    dependencies: businessConfigSchema
      ? { "@adobe/aio-commerce-lib-config": __LIB_CONFIG_RANGE__ }
      : {},
    imports: {
      [APP_CONFIG_IMPORT_ALIAS]: `./${RUNTIME_APP_CONFIG_PATH}`,
      ...(web && WEB_SRC_IMPORT_ALIAS),
    },
  };

  return {
    actionReferences: findActionReferences(config),
    after: { bundleAppConfig: appConfig.bundleAppConfig, encryptionKey },
    extensions,
    files: { generated, obsolete: appConfig.obsolete, scaffolds },
    obsoleteHookCommands: OBSOLETE_HOOK_COMMANDS,
    package: packageNeeds,
    typeScriptActions: typeScript,
  };
}
