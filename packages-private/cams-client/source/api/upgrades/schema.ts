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

import { PlanSchema, RUN_STATUSES } from "#lib/schema";

/** The plan the service returns for review. */
export const UpgradePlanAnswerSchema = v.object({
  plan: PlanSchema,
});

/** The status of an upgrade attempt, as the app reports it through the service. */
export const AttemptStatusSchema = v.object({
  activations: v.optional(
    v.object({
      execution: v.optional(v.string()),
      start: v.optional(v.string()),
    }),
  ),
  error: v.optional(
    v.object({
      key: v.string(),
      message: v.optional(v.string()),
    }),
  ),
  id: v.string(),
  result: v.optional(
    v.nullable(v.object({ appVersion: v.string(), snapshotId: v.string() })),
  ),
  status: v.picklist(RUN_STATUSES),
});
