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

import { hasBackendUiV2Components } from "#config/schema/admin-ui";

import {
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
} from "./paths";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";
import type { ActionReference } from "./types";

type Reference = { action: string; configPath: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Finds every `runtimeAction` and `runtimeActions` value nested in a config value.
 * @param value - The config value to search.
 * @param path - Dotted config path of `value`.
 * @yields {Reference} Each reference with its dotted config path.
 */
function* findReferences(value: unknown, path: string): Generator<Reference> {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      yield* findReferences(item, `${path}.${index}`);
    }

    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;

    if (key === "runtimeAction" && typeof child === "string") {
      yield { action: child, configPath: childPath };
    } else if (key === "runtimeActions" && Array.isArray(child)) {
      for (const [index, name] of child.entries()) {
        if (typeof name === "string") {
          yield { action: name, configPath: `${childPath}.${index}` };
        }
      }
    } else {
      yield* findReferences(child, childPath);
    }
  }
}

/**
 * The runtime actions the config references, with the extension point that must declare each one.
 * @param config - The app config.
 */
export function actionReferences(
  config: CommerceAppConfigOutputModel,
): ActionReference[] {
  const sections = [
    {
      extensionPointId: EXTENSIBILITY_EXTENSION_POINT_ID,
      name: "eventing",
      value: config.eventing,
      web: false,
    },
    {
      extensionPointId: EXTENSIBILITY_EXTENSION_POINT_ID,
      name: "webhooks",
      value: config.webhooks,
      web: true,
    },
    {
      extensionPointId: BACKEND_UI_V2_EXTENSION_POINT_ID,
      name: "adminUi",
      value: hasBackendUiV2Components(config) ? config.adminUi : undefined,
      web: false,
    },
  ];

  return sections.flatMap(({ name, value, ...section }) =>
    [...findReferences(value, name)].map((reference) => ({
      ...reference,
      ...section,
    })),
  );
}
