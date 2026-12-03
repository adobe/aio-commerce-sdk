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

import { nonEmptyStringValueSchema } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";

import { ExtensionSchema } from "#api/extensions/schema";

/** The schema of {@link WorkspaceParams}. */
export const WorkspaceParamsSchema = v.object({
  workspaceId: nonEmptyStringValueSchema("workspaceId"),
});

/** The extensions associated with a workspace, with only their id, status and scope. */
export const WorkspaceExtensionListSchema = v.array(
  v.pick(ExtensionSchema, ["currentStatus", "id", "scope"]),
);

/** The parameters of the calls that act on one workspace. */
export type WorkspaceParams = v.InferInput<typeof WorkspaceParamsSchema>;

/** The extension associated with a workspace, with only its id, status and scope. */
export type WorkspaceExtension = v.InferOutput<
  typeof WorkspaceExtensionListSchema
>[number];
