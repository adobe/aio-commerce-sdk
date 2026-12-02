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

import { nonEmptyStringValueSchema } from "@aio-commerce-sdk/common-utils/valibot";
import * as v from "valibot";

import {
  AppMetadataSchema,
  ExtensionSchema,
  SCOPE_SYNC_OUTCOMES,
} from "#api/extensions/schema";

/** The parameters to preview or create the association of a workspace with a Commerce instance. */
export const AssociationParamsSchema = v.object({
  projectId: nonEmptyStringValueSchema("projectId"),
  workspaceId: nonEmptyStringValueSchema("workspaceId"),
});

/** The parameters to preview or create the association of a workspace with a Commerce instance. */
export type AssociationParams = v.InferInput<typeof AssociationParamsSchema>;

/** The app that an association would create, flattened from its project, workspace and metadata. */
const PreviewAppSchema = v.object({
  appId: v.string(),
  description: v.optional(v.string()),
  displayName: v.optional(v.string()),
  projectId: v.string(),
  projectName: v.string(),
  version: v.optional(v.string()),
  workspaceId: v.string(),
  workspaceName: v.string(),
});

/** The fields of every verdict that refuses the association. */
const RefusedPreviewSchema = v.object({
  canAssociate: v.literal(false),
  message: v.string(),
});

/** What associating a workspace with a Commerce instance would produce. */
export const AssociationPreviewSchema = v.variant("canAssociate", [
  v.object({
    app: PreviewAppSchema,
    appConfig: v.looseObject({ metadata: AppMetadataSchema }),
    canAssociate: v.literal(true),
  }),
  v.variant("reasonCode", [
    v.object({
      ...RefusedPreviewSchema.entries,
      reasonCode: v.picklist(["app-not-associable", "invalid-app-config"]),
    }),
    v.object({
      ...RefusedPreviewSchema.entries,
      existingAssociationId: v.string(),
      reasonCode: v.literal("duplicate-association"),
    }),
    v.object({
      ...RefusedPreviewSchema.entries,
      existingAssociationId: v.string(),
      existingCommerceId: v.string(),
      reasonCode: v.literal("workspace-already-associated"),
    }),
  ]),
]);

/** The created extension and how the refresh of its scope tree ended. */
export const AssociationSchema = v.object({
  ...ExtensionSchema.entries,
  scopeSync: v.optional(v.picklist(SCOPE_SYNC_OUTCOMES)),
});
