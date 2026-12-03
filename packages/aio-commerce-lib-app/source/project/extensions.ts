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

import { describeInstallationAction } from "./actions";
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
import type { ActionNeeds, ExtensionNeeds, ObsoleteInput } from "./types";

/** The hook commands of the deprecated `aio-commerce-lib-app` binary. */
export const OBSOLETE_HOOK_COMMANDS = ["aio-commerce-lib-app hooks"];

/** Inputs superseded by the `include-ims-credentials` action annotation. */
const LEGACY_IMS_CREDENTIAL_INPUTS = [
  "AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
  "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS",
  "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID",
  "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL",
  "AIO_COMMERCE_AUTH_IMS_ORG_ID",
  "AIO_COMMERCE_AUTH_IMS_SCOPES",
];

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
      `aio commerce app hooks ${hook} --extension ${id}`,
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
 * Action inputs that the package inputs and the `include-ims-credentials` annotation replaced.
 *
 * @param actions - The generated actions by name.
 */
function obsoleteInputs(actions: Record<string, ActionNeeds>) {
  return Object.entries(actions).flatMap(([name, { annotations }]) => {
    const id = `${PACKAGE_NAME}/${name}`;
    const imsInputs = annotations["include-ims-credentials"]
      ? LEGACY_IMS_CREDENTIAL_INPUTS.map((input) => ({ action: id, input }))
      : [];

    return [
      ...imsInputs,
      { action: id, input: LOG_LEVEL_INPUT, value: LOG_LEVEL_VALUE },
    ] satisfies ObsoleteInput[];
  });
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
    obsoleteInputs: obsoleteInputs(actions),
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
      installation: action("installation", describeInstallationAction(config), {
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
    obsoleteInputs: [],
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
