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

import { posix } from "node:path";

/** The id of the extensibility extension point. */
export const EXTENSIBILITY_EXTENSION_POINT_ID = "commerce/extensibility/1";
/** The id of the business configuration extension point. */
export const CONFIGURATION_EXTENSION_POINT_ID = "commerce/configuration/1";
/** The id of the Admin UI extension point. */
export const BACKEND_UI_V2_EXTENSION_POINT_ID = "commerce/backend-ui/2";

/** The runtime package of every action lib-app generates. */
export const PACKAGE_NAME = "app-management";

/** The generated actions folder, relative to an extension point's folder. */
export const GENERATED_ACTIONS_DIR = `.generated/actions/${PACKAGE_NAME}`;

/** The package import alias generated actions use for the app config. */
export const APP_CONFIG_IMPORT_ALIAS = "#app.commerce.config";

/**
 * A path as an ESM import specifier relative to a folder.
 *
 * @param fromDir - The folder that imports, relative to the project root.
 * @param path - The imported file, relative to the project root.
 */
export function getImportSpecifier(fromDir: string, path: string) {
  const specifier = posix.relative(fromDir, path);
  return specifier.startsWith(".") ? specifier : `./${specifier}`;
}

/**
 * The folder of an extension point, relative to the project root.
 *
 * @param id - The extension point id, such as `commerce/extensibility/1`.
 */
export function getExtensionFolder(id: string) {
  return `src/${id.replaceAll("/", "-")}`;
}

/**
 * The `ext.config.yaml` of an extension point, relative to the project root.
 *
 * @param id - The extension point id, such as `commerce/extensibility/1`.
 */
export function getExtConfigPath(id: string) {
  return `${getExtensionFolder(id)}/ext.config.yaml`;
}

/**
 * A generated file of an extension point, relative to the project root.
 *
 * @param id - The extension point id, such as `commerce/extensibility/1`.
 * @param path - The file, relative to the extension point's `.generated` folder.
 */
export function getGeneratedPath(id: string, path: string) {
  return posix.join(getExtensionFolder(id), ".generated", path);
}

/**
 * A generated action file, relative to the project root.
 *
 * @param id - The extension point id, such as `commerce/extensibility/1`.
 * @param action - The action name.
 */
export function getGeneratedActionPath(id: string, action: string) {
  return posix.join(
    getExtensionFolder(id),
    GENERATED_ACTIONS_DIR,
    `${action}.js`,
  );
}

/** The app manifest that generated actions read, relative to the project root. */
export const MANIFEST_PATH = getGeneratedPath(
  EXTENSIBILITY_EXTENSION_POINT_ID,
  "app.commerce.manifest.json",
);

/** The runtime config module that generated actions import, relative to the project root. */
export const RUNTIME_APP_CONFIG_PATH = getGeneratedPath(
  EXTENSIBILITY_EXTENSION_POINT_ID,
  "app.commerce.config.js",
);

/** The business config schema, relative to the project root. */
export const CONFIG_SCHEMA_PATH = getGeneratedPath(
  CONFIGURATION_EXTENSION_POINT_ID,
  "configuration-schema.json",
);
