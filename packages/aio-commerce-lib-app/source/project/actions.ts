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
  GENERATED_ACTIONS_DIR,
  getExtensionFolder,
  getImportSpecifier,
} from "./paths";
import {
  CUSTOM_SCRIPTS_TEMPLATE,
  INSTALLATION_ACTION_TEMPLATE,
} from "./templates";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

/** The placeholder of the custom script imports in the installation template. */
const CUSTOM_SCRIPTS_IMPORTS = "// {{CUSTOM_SCRIPTS_IMPORTS}}";
/** The placeholder of the custom script map in the installation template. */
const CUSTOM_SCRIPTS_MAP = "// {{CUSTOM_SCRIPTS_MAP}}";
/** The placeholder of the custom script loader in the installation template. */
const CUSTOM_SCRIPTS_LOADER = "// {{CUSTOM_SCRIPTS_LOADER}}";

/**
 * Renders the source of the installation action, with a loader for the custom installation scripts
 * when the config has any.
 *
 * @param config - The app config, which lists the custom installation steps.
 */
export function renderInstallationAction(config: CommerceAppConfigOutputModel) {
  const template = INSTALLATION_ACTION_TEMPLATE;

  if (!hasCustomInstallationSteps(config)) {
    return template.replace(
      CUSTOM_SCRIPTS_LOADER,
      "// No custom installation scripts configured",
    );
  }

  const actionDir = posix.join(
    getExtensionFolder(EXTENSIBILITY_EXTENSION_POINT_ID),
    GENERATED_ACTIONS_DIR,
  );

  const steps = config.installation.customInstallationSteps;
  const imports = steps
    .map(
      (step, index) =>
        `import * as customScript${index} from "${getImportSpecifier(actionDir, step.script)}";`,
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
