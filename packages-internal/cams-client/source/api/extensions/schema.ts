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

import { CommerceEnvSchema } from "@adobe/aio-commerce-lib-core/commerce";
import * as v from "valibot";

import { InProgressRefusalSchema } from "#lib/refusals";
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
  commerceBaseUrl: v.nullable(v.string()),
  commerceEnv: v.nullable(CommerceEnvSchema),
  commerceId: v.string(),
  workspaceId: v.string(),
  workspaceName: v.string(),
});

/** One entry of the status history of an extension. */
const StatusEntrySchema = v.object({
  attemptId: v.nullable(v.string()),
  error: v.nullable(
    v.object({
      code: v.nullable(v.string()),
      message: v.nullable(v.string()),
    }),
  ),
  seq: v.number(),
  source: v.picklist(["USER", "S2S", "SYSTEM"]),
  status: v.picklist(EXTENSION_STATUSES),
  timestamp: v.string(),
  upgradeMode: v.nullable(v.picklist(["auto", "manual"])),
  userDisplayName: v.nullable(v.string()),
  version: v.nullable(v.string()),
});

/** The metadata of an app, with its display fields typed and the rest kept as the app wrote it. */
export const AppMetadataSchema = v.looseObject({
  description: v.optional(v.string()),
  displayName: v.optional(v.string()),
  version: v.optional(v.string()),
});

/** The schema of {@link AppConfig}. */
export const AppConfigSchema = v.looseObject({
  metadata: v.optional(AppMetadataSchema),
});

/** A Developer Console id, as a string. */
// CAMS copies the ids from the Console's records, which hold some of them as numbers.
const ConsoleIdSchema = v.pipe(
  v.union([v.string(), v.number()]),
  v.transform(String),
);

/**
 * The Developer Console project of an extension, as CAMS keeps it. `orgId` is the Console's own id
 * of the organization, not the IMS org code.
 */
const ConsoleProjectSchema = v.looseObject({
  id: v.optional(ConsoleIdSchema),
  name: v.optional(v.string()),
  orgId: v.optional(ConsoleIdSchema),
  title: v.optional(v.string()),
});

/** The Developer Console workspace of an extension, as CAMS keeps it. */
const ConsoleWorkspaceSchema = v.looseObject({
  id: v.optional(ConsoleIdSchema),
  name: v.optional(v.string()),
  title: v.optional(v.string()),
});

/** The schema of {@link Extension}. */
export const ExtensionSchema = v.object({
  configuration: v.object({
    appConfig: v.nullable(AppConfigSchema),
    icon: v.nullable(v.string()),
    project: v.nullish(ConsoleProjectSchema),
    status: v.array(StatusEntrySchema),
    workspace: v.nullish(ConsoleWorkspaceSchema),
  }),
  createdAt: v.nullable(v.string()),
  currentStatus: v.nullable(v.picklist(EXTENSION_STATUSES)),
  currentVersion: v.string(),
  description: v.nullable(v.string()),
  disabled: v.boolean(),
  expiresAt: v.nullable(v.string()),
  extId: v.string(),
  extName: v.string(),
  extensionPoints: v.unknown(),
  id: v.string(),
  name: v.string(),
  rowVersion: v.number(),
  scope: ExtensionScopeSchema,
  supportEmail: v.nullable(v.string()),
  title: v.string(),
  updatedAt: v.nullable(v.string()),
});

/** The extensions on a Commerce instance. */
export const ExtensionListSchema = v.array(ExtensionSchema);

/** The outcomes of a refresh of the scope tree that the scope sync route answers. */
const SCOPE_SYNC_ROUTE_OUTCOMES = ["REFRESHED", "STALE"] as const;

/** The outcomes of a refresh of the scope tree that an association reports. */
export const SCOPE_SYNC_OUTCOMES = [
  ...SCOPE_SYNC_ROUTE_OUTCOMES,
  "FAILED",
  "UNKNOWN",
] as const;

/** The schema of {@link ScopeSync}. */
export const ScopeSyncSchema = v.object({
  outcome: v.picklist(SCOPE_SYNC_ROUTE_OUTCOMES),
  scopes: v.array(v.unknown()),
});

/** The schema of {@link Unassociation}. */
export const UnassociationSchema = v.object({
  appCleanup: v.picklist(["DONE", "NOOP"]),
  extension: ExtensionSchema,
});

/** The schema of {@link UpdateExtensionParams}. */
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

/** A status an extension can have. */
export type ExtensionStatus = (typeof EXTENSION_STATUSES)[number];

/** An extension: the association of an App Builder app with a Commerce instance. */
export type Extension = v.InferOutput<typeof ExtensionSchema>;

/** The configuration of an app, with its metadata typed and the rest kept as the app wrote it. */
export type AppConfig = v.InferOutput<typeof AppConfigSchema>;

/** The scope tree of an app after a refresh, `REFRESHED` from Commerce or `STALE` as stored. */
export type ScopeSync = v.InferOutput<typeof ScopeSyncSchema>;

/** The unassociated extension and the result of the cleanup in the app. */
export type Unassociation = v.InferOutput<typeof UnassociationSchema>;

/** The refusals of an update of an extension, by `kind`. */
export const UpdateRefusalSchema = v.variant("kind", [
  v.object({ kind: v.literal("stale-config"), message: v.string() }),
]);

/**
 * How an update of an extension ended: the `updated` extension, or `stale-config` when the version
 * to change is not the current one.
 */
export type ExtensionUpdateOutcome =
  | { kind: "updated"; extension: Extension }
  | v.InferOutput<typeof UpdateRefusalSchema>;

/** The refusals of an unassociation, by `kind`. */
export const UnassociationRefusalSchema = v.variant("kind", [
  InProgressRefusalSchema,
  v.object({ kind: v.literal("uninstall-required"), message: v.string() }),
]);

/**
 * How the unassociation of an extension ended: `unassociated` with the cleanup result,
 * `already-unassociated`, or a refusal whose `kind` tells why it was not unassociated.
 */
export type ExtensionDeletionOutcome =
  | { kind: "unassociated"; unassociation: Unassociation }
  | { kind: "already-unassociated" }
  | v.InferOutput<typeof UnassociationRefusalSchema>;
