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

/** biome-ignore-all lint/performance/noBarrelFile: This is the public API for the grid-columns entrypoint. */

/**
 * Builders for the `commerce/backend-ui/2` grid column wire contract.
 *
 * Provides request parsing and response envelope construction for runtime
 * actions registered under `adminUi.<grid>.gridColumns.runtimeAction`.
 *
 * @packageDocumentation
 */

export { getGridColumnAclResourceId } from "./acl-resource-id";
export { parseGridRequest } from "./requests/presets";
export {
  GridRequestSchema,
  GridRowContextSchema,
  GridTypeSchema,
} from "./requests/schema";
export { errorGridResponse, okGridResponse } from "./responses/presets";

export type { AdminUiEntity } from "#api/lib/acl-resource-id";
export type {
  GridRequest,
  GridRowContext,
  GridType,
} from "./requests/types";
export type {
  GridErrorBody,
  GridRow,
  GridSuccessBody,
} from "./responses/types";
