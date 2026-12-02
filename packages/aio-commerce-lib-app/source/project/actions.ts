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

import { hasCustomInstallationSteps } from "#config/schema/installation";

import {
  EXTENSIBILITY_EXTENSION_POINT_ID,
  extensionFolder,
  GENERATED_ACTIONS_DIR,
} from "./paths";
import { ACTION_TEMPLATES, CUSTOM_SCRIPTS_TEMPLATE } from "./templates";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

const CUSTOM_SCRIPTS_IMPORTS = "// {{CUSTOM_SCRIPTS_IMPORTS}}";
const CUSTOM_SCRIPTS_MAP = "// {{CUSTOM_SCRIPTS_MAP}}";
const CUSTOM_SCRIPTS_LOADER = "// {{CUSTOM_SCRIPTS_LOADER}}";

/**
 * A path as an ESM import specifier relative to a folder.
 * @param fromDir - The folder that imports, relative to the project root.
 * @param path - The imported file, relative to the project root.
 */
export function importSpecifier(fromDir: string, path: string) {
  const specifier = posix.relative(fromDir, path);

  return specifier.startsWith(".") ? specifier : `./${specifier}`;
}

/**
 * The installation action, with a loader for the custom installation scripts when the config has any.
 * @param config - The app config.
 */
function installationAction(config: CommerceAppConfigOutputModel) {
  const template = ACTION_TEMPLATES.installation;

  if (!hasCustomInstallationSteps(config)) {
    return template.replace(
      CUSTOM_SCRIPTS_LOADER,
      "// No custom installation scripts configured",
    );
  }

  const actionDir = posix.join(
    extensionFolder(EXTENSIBILITY_EXTENSION_POINT_ID),
    GENERATED_ACTIONS_DIR,
  );

  const steps = config.installation.customInstallationSteps;

  const imports = steps
    .map(
      (step, index) =>
        `import * as customScript${index} from "${importSpecifier(actionDir, step.script)}";`,
    )
    .join("\n");

  const scripts = steps
    .map((step, index) => `      "${step.script}": customScript${index},`)
    .join("\n");

  const loader = CUSTOM_SCRIPTS_TEMPLATE.replace(
    CUSTOM_SCRIPTS_IMPORTS,
    imports,
  ).replace(CUSTOM_SCRIPTS_MAP, scripts);

  return template
    .replace(CUSTOM_SCRIPTS_LOADER, loader)
    .replace(
      "const args = { appConfig };",
      "const args = { appConfig, customScriptsLoader };",
    );
}

/**
 * The content of a generated runtime action.
 * @param name - The action name.
 * @param config - The app config.
 */
export function actionContent(
  name: keyof typeof ACTION_TEMPLATES,
  config: CommerceAppConfigOutputModel,
) {
  return name === "installation"
    ? installationAction(config)
    : ACTION_TEMPLATES[name];
}
