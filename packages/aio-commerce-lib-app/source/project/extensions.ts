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
  ADMIN_UI_GRID_COLUMN_ENTITIES,
  ADMIN_UI_MASS_ACTION_ENTITIES,
  ADMIN_UI_VIEW_BUTTON_ENTITIES,
} from "#config/schema/admin-ui";

import {
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  extConfigPath,
  GENERATED_ACTIONS_DIR,
  PACKAGE_NAME,
} from "./paths";

import type { AdminUi } from "#config/schema/admin-ui";
import type { ExtensionPointId } from "./paths";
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

const LOG_LEVEL_INPUT = "LOG_LEVEL";
const LOG_LEVEL_VALUE = "$LOG_LEVEL";

/** The input that gives an action the business config encryption key. */
export const ENCRYPTION_KEY_INPUT = "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY";

type ActionOptions = {
  encryptionKey?: boolean;
  imsCredentials?: boolean;
  timeout?: number;
};

/**
 * The command a hook runs.
 * @param hook - The App Builder hook.
 * @param id - The extension point the hook belongs to.
 */
function hookCommand(hook: string, id: ExtensionPointId) {
  return `aio commerce app hooks ${hook} --extension ${id}`;
}

/**
 * Hook commands for an extension point.
 * @param id - The extension point.
 * @param hooks - The App Builder hooks it needs.
 */
function hookCommands(id: ExtensionPointId, hooks: string[]) {
  return Object.fromEntries(hooks.map((hook) => [hook, hookCommand(hook, id)]));
}

/**
 * A generated runtime action.
 * @param name - The action name.
 * @param options - What the action needs.
 */
function action(name: string, options: ActionOptions = {}): ActionNeeds {
  return {
    annotations: {
      final: true,
      "require-adobe-auth": true,
      ...(options.imsCredentials === true && {
        "include-ims-credentials": true,
      }),
    },
    defaults: { runtime: "nodejs:26" },
    function: `${GENERATED_ACTIONS_DIR}/${name}.js`,
    inputs:
      options.encryptionKey === true
        ? { [ENCRYPTION_KEY_INPUT]: `$${ENCRYPTION_KEY_INPUT}` }
        : {},
    ...(options.timeout !== undefined && {
      limits: { timeout: options.timeout },
    }),
    web: "yes",
  };
}

/**
 * The runtime package that holds the generated actions.
 * @param actions - The actions by name.
 */
function runtimePackage(actions: Record<string, ActionNeeds>) {
  return {
    [PACKAGE_NAME]: {
      actions,
      inputs: { [LOG_LEVEL_INPUT]: LOG_LEVEL_VALUE },
      license: "Apache-2.0",
    },
  };
}

/**
 * Action inputs that the package inputs and the `include-ims-credentials` annotation replaced.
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
 * An extension point that holds generated actions.
 * @param id - The extension point.
 * @param hooks - The App Builder hooks it needs.
 * @param actions - The generated actions by name.
 */
function actionsExtension(
  id: ExtensionPointId,
  hooks: string[],
  actions: Record<string, ActionNeeds>,
): ExtensionNeeds {
  return {
    extConfigPath: extConfigPath(id),
    extensionPointId: id,
    hooks: hookCommands(id, hooks),
    obsoleteInputs: obsoleteInputs(actions),
    packages: runtimePackage(actions),
    view: [],
    workerProcess: Object.keys(actions).map(
      (name) => `${PACKAGE_NAME}/${name}`,
    ),
  };
}

/**
 * The extensibility extension point, which every app needs for app management.
 * @param needsEncryptionKey - Whether the installation action needs the encryption key of the
 * business config, which it does when the config has password fields.
 */
export function extensibilityExtension(needsEncryptionKey: boolean) {
  return actionsExtension(
    EXTENSIBILITY_EXTENSION_POINT_ID,
    ["pre-app-build", "post-app-deploy"],
    {
      "app-config": action("app-config"),
      association: action("association", { imsCredentials: true }),
      installation: action("installation", {
        encryptionKey: needsEncryptionKey,
        imsCredentials: true,
        timeout: 600_000,
      }),
    },
  );
}

/** The configuration extension point, which serves the business configuration. */
export function configurationExtension() {
  return actionsExtension(CONFIGURATION_EXTENSION_POINT_ID, ["pre-app-build"], {
    config: action("config", { encryptionKey: true }),
    "scope-tree": action("scope-tree"),
  });
}

/**
 * The unique `runtimeAction` values of the worker entries in an `adminUi` config.
 * @param adminUi - The Admin UI config.
 */
function adminUiWorkerActions(adminUi: AdminUi | undefined) {
  const gridColumns = ADMIN_UI_GRID_COLUMN_ENTITIES.map(
    (key) => adminUi?.[key]?.gridColumns?.runtimeAction,
  ).filter((name) => name !== undefined);

  const massActions = ADMIN_UI_MASS_ACTION_ENTITIES.flatMap(
    (key) => adminUi?.[key]?.massActions ?? [],
  ).flatMap((entry) => (entry.type === "worker" ? [entry.runtimeAction] : []));

  const viewButtons = ADMIN_UI_VIEW_BUTTON_ENTITIES.flatMap(
    (key) => adminUi?.[key]?.viewButtons ?? [],
  ).flatMap((entry) => (entry.type === "worker" ? [entry.runtimeAction] : []));

  return [...new Set([...gridColumns, ...massActions, ...viewButtons])];
}

/**
 * Whether the Admin UI config needs a web view: a menu, a replaced native page, or a view-type
 * button or mass action.
 * @param adminUi - The Admin UI config.
 */
export function hasAdminUiView(adminUi: AdminUi | undefined) {
  if (
    adminUi?.menu !== undefined ||
    (adminUi?.nativeUi?.replacedPages.length ?? 0) > 0
  ) {
    return true;
  }

  const entries = [
    ...ADMIN_UI_VIEW_BUTTON_ENTITIES.flatMap(
      (key) => adminUi?.[key]?.viewButtons ?? [],
    ),
    ...ADMIN_UI_MASS_ACTION_ENTITIES.flatMap(
      (key) => adminUi?.[key]?.massActions ?? [],
    ),
  ];

  return entries.some((entry) => entry.type === "view");
}

/**
 * The Admin UI extension point.
 * @param adminUi - The Admin UI config.
 */
export function backendUiExtension(
  adminUi: AdminUi | undefined,
): ExtensionNeeds {
  const id = BACKEND_UI_V2_EXTENSION_POINT_ID;
  const hasView = hasAdminUiView(adminUi);

  return {
    extConfigPath: extConfigPath(id),
    extensionPointId: id,
    hooks: hookCommands(id, ["pre-app-build", "pre-app-dev", "pre-app-run"]),
    obsoleteInputs: [],
    packages: {},
    view: hasView ? ["index.html"] : [],
    ...(hasView && { web: "web-src" }),
    workerProcess: adminUiWorkerActions(adminUi),
  };
}
