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

import { isTypeScriptConfig } from "#config/lib/parser";
import { hasBackendUiV2Components } from "#config/schema/admin-ui";
import { hasBusinessConfigSchema } from "#config/schema/business-configuration";

import { actionContent } from "./actions";
import { appConfigFiles } from "./app-config";
import {
  backendUiExtension,
  configurationExtension,
  extensibilityExtension,
  hasAdminUiView,
  OBSOLETE_HOOK_COMMANDS,
} from "./extensions";
import { generatedActionPath } from "./paths";
import { actionReferences } from "./references";
import { TYPESCRIPT_PACKAGE, TYPESCRIPT_SCAFFOLD } from "./typescript";
import { WEB_SRC_IMPORT_ALIAS, webSrcScaffolds } from "./web-src";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";
import type { ExtensionPointId } from "./paths";
import type {
  ConfigSource,
  ExtensionNeeds,
  PackageNeeds,
  ProjectDescription,
} from "./types";

/**
 * The generated action files of an extension point.
 * @param extension - The extension point.
 * @param config - The app config.
 */
function actionFiles(
  extension: ExtensionNeeds,
  config: CommerceAppConfigOutputModel,
) {
  return Object.values(extension.packages).flatMap(({ actions }) =>
    Object.keys(actions).map((name): [string, string] => [
      // SAFETY: `extensionNeeds` builds each extension from an ExtensionPointId.
      generatedActionPath(extension.extensionPointId as ExtensionPointId, name),

      // SAFETY: `extensionNeeds` names the generated actions after the keys of ACTION_TEMPLATES.
      actionContent(name as Parameters<typeof actionContent>[0], config),
    ]),
  );
}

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

  const hasPasswordFields =
    businessConfigSchema &&
    config.businessConfig.schema.some((field) => field.type === "password");

  const hasView =
    hasBackendUiV2Components(config) && hasAdminUiView(config.adminUi);

  const extensions = [
    ...(hasBackendUiV2Components(config)
      ? [backendUiExtension(config.adminUi)]
      : []),
    ...(businessConfigSchema ? [configurationExtension()] : []),
    extensibilityExtension(hasPasswordFields),
  ];

  const { after, generated, imports, obsolete } = appConfigFiles(
    config,
    source,
  );

  const packageNeeds: PackageNeeds = {
    ...(typeScript && TYPESCRIPT_PACKAGE),
    dependencies: businessConfigSchema
      ? { "@adobe/aio-commerce-lib-config": __LIB_CONFIG_RANGE__ }
      : {},
    imports: { ...imports, ...(hasView && WEB_SRC_IMPORT_ALIAS) },
  };

  return {
    actionReferences: actionReferences(config),
    after,
    extensions,
    files: {
      generated: {
        ...generated,
        ...Object.fromEntries(
          extensions.flatMap((extension) => actionFiles(extension, config)),
        ),
      },
      obsolete,
      scaffolds: [
        ...(typeScript ? [TYPESCRIPT_SCAFFOLD] : []),
        ...(hasView
          ? webSrcScaffolds(config.metadata.displayName, typeScript)
          : []),
      ],
    },
    obsoleteHookCommands: OBSOLETE_HOOK_COMMANDS,
    package: packageNeeds,
    typeScriptActions: typeScript,
  };
}
