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

import * as v from "valibot";

import { ExtensionParamsSchema } from "#lib/schema";

/** The statuses an extension can have. */
export const EXTENSION_STATUSES = [
  "ASSOCIATED",
  "INSTALLING",
  "PARTIALLY_INSTALLED",
  "INSTALLED",
  "UNINSTALLING",
  "UNINSTALLED",
  "UNASSOCIATED",
  "UPGRADE_AVAILABLE",
  "UPGRADE_FAILED",
  "UPGRADE_SUCCEEDED",
  "UPGRADING",
] as const;

/** The workspace and the Commerce instance an extension is associated with. */
const ExtensionScopeSchema = v.object({
  commerceBaseUrl: v.optional(v.nullable(v.string())),
  commerceEnv: v.optional(v.nullable(v.picklist(["paas", "saas"]))),
  commerceId: v.optional(v.string()),
  workspaceId: v.optional(v.string()),
  workspaceName: v.optional(v.string()),
});

/** One entry of the status history of an extension. */
const StatusEntrySchema = v.object({
  attemptId: v.nullish(v.string()),
  error: v.nullish(
    v.object({
      code: v.nullish(v.string()),
      message: v.nullish(v.string()),
    }),
  ),
  seq: v.optional(v.number()),
  source: v.nullish(v.picklist(["USER", "S2S", "SYSTEM"])),
  status: v.nullish(v.string()),
  timestamp: v.nullish(v.string()),
  upgradeMode: v.nullish(v.picklist(["auto", "manual"])),
  userDisplayName: v.nullish(v.string()),
  version: v.nullish(v.string()),
});

/** The configuration of an app, with its metadata typed and the rest kept as the app wrote it. */
export const AppConfigSchema = v.looseObject({
  metadata: v.nullish(
    v.looseObject({
      description: v.nullish(v.string()),
      displayName: v.nullish(v.string()),
      version: v.nullish(v.string()),
    }),
  ),
});

/** An extension: the association of an App Builder app with a Commerce instance. */
export const ExtensionSchema = v.object({
  configuration: v.nullish(
    v.object({
      appConfig: v.nullish(AppConfigSchema),
      icon: v.nullish(v.string()),
      project: v.optional(v.unknown()),
      status: v.nullish(v.array(StatusEntrySchema)),
      workspace: v.optional(v.unknown()),
    }),
  ),
  createdAt: v.nullish(v.string()),
  currentStatus: v.nullish(v.picklist(EXTENSION_STATUSES)),
  currentVersion: v.nullish(v.string()),
  description: v.nullish(v.string()),
  disabled: v.optional(v.boolean()),
  expiresAt: v.nullish(v.string()),
  extId: v.nullish(v.string()),
  extName: v.nullish(v.string()),
  extensionPoints: v.optional(v.unknown()),
  id: v.string(),
  name: v.nullish(v.string()),
  rowVersion: v.optional(v.number()),
  scope: v.optional(ExtensionScopeSchema),
  supportEmail: v.nullish(v.string()),
  title: v.nullish(v.string()),
  updatedAt: v.nullish(v.string()),
});

/** The extensions on a Commerce instance. */
export const ExtensionListSchema = v.array(ExtensionSchema);

/** The outcomes of a refresh of the scope tree of an app. */
export const SCOPE_SYNC_OUTCOMES = [
  "REFRESHED",
  "STALE",
  "FAILED",
  "UNKNOWN",
] as const;

/** The scope tree of an app after a refresh from Commerce. */
export const ScopeSyncSchema = v.object({
  outcome: v.picklist(SCOPE_SYNC_OUTCOMES),
  scopes: v.optional(v.unknown()),
});

/** The unassociated extension and the result of the cleanup in the app. */
export const UnassociationSchema = v.object({
  appCleanup: v.picklist(["DONE", "NOOP", "ERROR"]),
  extension: ExtensionSchema,
});

/** The parameters to update an extension. */
export const UpdateExtensionParamsSchema = v.object({
  ...ExtensionParamsSchema.entries,
  appConfig: v.optional(v.record(v.string(), v.unknown())),
  description: v.optional(v.string()),
  disabled: v.optional(v.boolean()),
  extensionPoints: v.optional(v.record(v.string(), v.unknown())),
  icon: v.optional(v.string()),
  ifMatch: v.optional(v.string()),
  supportEmail: v.optional(v.string()),
  title: v.optional(v.string()),
});

/**
 * The parameters to update an extension. Only the fields given are changed. `ifMatch` is the
 * `ETag` of the version to update, as CAMS returned it.
 */
export type UpdateExtensionParams = v.InferInput<
  typeof UpdateExtensionParamsSchema
>;
