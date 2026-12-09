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

import { hasAdminUiView } from "#config/schema/admin-ui";

import { renderInstallationAction } from "./actions";
import {
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  GENERATED_ACTIONS_DIR,
  getExtConfigPath,
  getGeneratedActionPath,
  PACKAGE_NAME,
} from "./paths";
import { findAdminUiReferences } from "./references";
import {
  APP_CONFIG_ACTION_TEMPLATE,
  ASSOCIATION_ACTION_TEMPLATE,
  CONFIG_ACTION_TEMPLATE,
  SCOPE_TREE_ACTION_TEMPLATE,
} from "./templates";

import type { AdminUi } from "#config/schema/admin-ui";
import type { CommerceAppConfigOutputModel } from "#config/schema/app";
import type { ActionNeeds, ExtensionNeeds } from "./types";

/**
 * The variables that make aio fail the build when the `pre-app-build` hook fails, and reload the app
 * config and the environment after the hooks, so the command uses what a hook wrote. aio reads each
 * value as a comma-separated list of hook names. It reloads after `pre-app-build` and `pre-app-run`;
 * it doesn't reload after `pre-app-dev` yet, so that name takes effect once aio does.
 */
export const HOOK_VARIABLES = {
  AIO_FAIL_ON_HOOK_ERROR: "pre-app-build",
  AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build,pre-app-run,pre-app-dev",
  AIO_RELOAD_ENV_ON_PRE_HOOKS: "pre-app-build,pre-app-run,pre-app-dev",
};

/** The input that gives an action its log level. */
const LOG_LEVEL_INPUT = "LOG_LEVEL";
/** The value of {@link LOG_LEVEL_INPUT}, read from the environment. */
const LOG_LEVEL_VALUE = "$LOG_LEVEL";

/** The input that gives an action the business config encryption key. */
const ENCRYPTION_KEY_INPUT = "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY";

/** Whether a generated action gets the encryption key and the IMS credentials, and its timeout. */
type ActionOptions = {
  encryptionKey?: boolean;
  imsCredentials?: boolean;
  timeout?: number;
};

/** A generated runtime action: what its `ext.config.yaml` entry needs, and its file content. */
type GeneratedAction = { needs: ActionNeeds; content: string };

/**
 * Hook commands for an extension point.
 *
 * @param id - The extension point id, such as `commerce/extensibility/1`.
 * @param hooks - The App Builder hooks it needs, such as `pre-app-build`.
 */
function hookCommands(id: string, hooks: string[]) {
  return Object.fromEntries(
    hooks.map((hook) => [
      hook,
      `aio commerce app hooks ${hook} --extension-point ${id}`,
    ]),
  );
}

/**
 * A generated runtime action.
 *
 * @param name - The action name, which names its file.
 * @param content - The content of its file.
 * @param options - What the action needs besides the defaults.
 */
function action(
  name: string,
  content: string,
  {
    encryptionKey = false,
    imsCredentials = false,
    timeout,
  }: ActionOptions = {},
): GeneratedAction {
  const needs: ActionNeeds = {
    annotations: { final: true, "require-adobe-auth": true },
    defaults: { runtime: "nodejs:26" },
    function: `${GENERATED_ACTIONS_DIR}/${name}.js`,
    inputs: {},
    web: "yes",
  };

  if (imsCredentials) {
    needs.annotations["include-ims-credentials"] = true;
  }

  if (encryptionKey) {
    needs.inputs[ENCRYPTION_KEY_INPUT] = `$${ENCRYPTION_KEY_INPUT}`;
  }

  if (timeout !== undefined) {
    needs.limits = { timeout };
  }

  return { content, needs };
}

/**
 * An extension point that holds generated actions, and the files of those actions by path.
 *
 * @param id - The extension point id, such as `commerce/extensibility/1`.
 * @param hooks - The App Builder hooks it needs, such as `pre-app-build`.
 * @param generatedActions - The generated actions by name.
 */
function actionsExtension(
  id: string,
  hooks: string[],
  generatedActions: Record<string, GeneratedAction>,
) {
  const actions: Record<string, ActionNeeds> = {};
  const files: Record<string, string> = {};

  for (const [name, { content, needs }] of Object.entries(generatedActions)) {
    actions[name] = needs;
    files[getGeneratedActionPath(id, name)] = content;
  }

  const extension: ExtensionNeeds = {
    extConfigPath: getExtConfigPath(id),
    extensionPointId: id,
    hooks: hookCommands(id, hooks),
    packages: {
      [PACKAGE_NAME]: {
        actions,
        inputs: { [LOG_LEVEL_INPUT]: LOG_LEVEL_VALUE },
        license: "Apache-2.0",
      },
    },
    view: [],
    workerProcess: Object.keys(actions).map(
      (name) => `${PACKAGE_NAME}/${name}`,
    ),
  };

  return { extension, files };
}

/**
 * The extensibility extension point, which every app needs for app management.
 *
 * @param config - The app config, whose custom installation steps the installation action loads.
 * @param needsEncryptionKey - Whether the installation action needs the encryption key of the
 * business config.
 */
export function describeExtensibilityExtension(
  config: CommerceAppConfigOutputModel,
  needsEncryptionKey: boolean,
) {
  return actionsExtension(
    EXTENSIBILITY_EXTENSION_POINT_ID,
    ["pre-app-build", "post-app-deploy"],
    {
      "app-config": action("app-config", APP_CONFIG_ACTION_TEMPLATE),
      association: action("association", ASSOCIATION_ACTION_TEMPLATE, {
        imsCredentials: true,
      }),
      installation: action("installation", renderInstallationAction(config), {
        encryptionKey: needsEncryptionKey,
        imsCredentials: true,
        timeout: 600_000,
      }),
    },
  );
}

/** The configuration extension point, which serves the business configuration. */
export function describeConfigurationExtension() {
  return actionsExtension(CONFIGURATION_EXTENSION_POINT_ID, ["pre-app-build"], {
    config: action("config", CONFIG_ACTION_TEMPLATE, { encryptionKey: true }),
    "scope-tree": action("scope-tree", SCOPE_TREE_ACTION_TEMPLATE),
  });
}

/**
 * The Admin UI extension point.
 *
 * @param adminUi - The Admin UI config, whose worker entries name the actions.
 */
export function describeBackendUiExtension(adminUi: AdminUi) {
  const id = BACKEND_UI_V2_EXTENSION_POINT_ID;
  const extension: ExtensionNeeds = {
    extConfigPath: getExtConfigPath(id),
    extensionPointId: id,
    hooks: hookCommands(id, ["pre-app-build", "pre-app-dev", "pre-app-run"]),
    packages: {},
    view: [],
    workerProcess: [
      ...new Set(
        findAdminUiReferences(adminUi).map((reference) => reference.action),
      ),
    ],
  };

  if (hasAdminUiView(adminUi)) {
    extension.view = ["index.html"];
    extension.web = "web-src";
  }

  return extension;
}
