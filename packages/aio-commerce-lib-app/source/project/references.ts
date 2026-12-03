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
  hasBackendUiV2Components,
} from "#config/schema/admin-ui";

import {
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
} from "./paths";

import type { AdminUi } from "#config/schema/admin-ui";
import type { CommerceAppConfigOutputModel } from "#config/schema/app";
import type { ActionReference } from "./types";

/** A runtime action reference and where the config holds it. */
type Reference = { action: string; configPath: string };

/**
 * The runtime actions of the worker entries in an `adminUi` config: the grid columns, then the
 * worker mass actions, then the worker view buttons.
 *
 * @param adminUi - The Admin UI config, whose worker entries reference the actions.
 */
export function findAdminUiReferences(adminUi: AdminUi) {
  const references: Reference[] = [];

  for (const entity of ADMIN_UI_GRID_COLUMN_ENTITIES) {
    const action = adminUi[entity]?.gridColumns?.runtimeAction;

    if (action !== undefined) {
      references.push({
        action,
        configPath: `adminUi.${entity}.gridColumns.runtimeAction`,
      });
    }
  }

  for (const entity of ADMIN_UI_MASS_ACTION_ENTITIES) {
    for (const [index, entry] of (
      adminUi[entity]?.massActions ?? []
    ).entries()) {
      if (entry.type === "worker") {
        references.push({
          action: entry.runtimeAction,
          configPath: `adminUi.${entity}.massActions.${index}.runtimeAction`,
        });
      }
    }
  }

  for (const entity of ADMIN_UI_VIEW_BUTTON_ENTITIES) {
    for (const [index, entry] of (
      adminUi[entity]?.viewButtons ?? []
    ).entries()) {
      if (entry.type === "worker") {
        references.push({
          action: entry.runtimeAction,
          configPath: `adminUi.${entity}.viewButtons.${index}.runtimeAction`,
        });
      }
    }
  }

  return references;
}

/**
 * The runtime actions the config references, with the extension point that must declare each one.
 *
 * @param config - The app config, whose events, webhooks and Admin UI reference the actions.
 */
export function findActionReferences(
  config: CommerceAppConfigOutputModel,
): ActionReference[] {
  const references: ActionReference[] = [];

  for (const source of ["commerce", "external"] as const) {
    for (const [i, provider] of (config.eventing?.[source] ?? []).entries()) {
      for (const [j, event] of provider.events.entries()) {
        for (const [k, action] of event.runtimeActions.entries()) {
          references.push({
            action,
            configPath: `eventing.${source}.${i}.events.${j}.runtimeActions.${k}`,
            extensionPointId: EXTENSIBILITY_EXTENSION_POINT_ID,
            web: false,
          });
        }
      }
    }
  }

  for (const [index, webhook] of (config.webhooks ?? []).entries()) {
    if ("runtimeAction" in webhook) {
      references.push({
        action: webhook.runtimeAction,
        configPath: `webhooks.${index}.runtimeAction`,
        extensionPointId: EXTENSIBILITY_EXTENSION_POINT_ID,
        web: true,
      });
    }
  }

  if (hasBackendUiV2Components(config)) {
    for (const reference of findAdminUiReferences(config.adminUi)) {
      references.push({
        ...reference,
        extensionPointId: BACKEND_UI_V2_EXTENSION_POINT_ID,
        web: false,
      });
    }
  }

  return references;
}
