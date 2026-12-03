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

import {
  AlreadyCurrentRefusalSchema,
  InProgressRefusalSchema,
  MissingRequiredConfigurationRefusalSchema,
  NotAssociatedRefusalSchema,
  NotInstalledRefusalSchema,
  PlanBlockedRefusalSchema,
  StalePlanRefusalSchema,
} from "#lib/refusals";

import type { PlanPreview, RunStatus } from "#lib/schema";

/** The schema of {@link UpgradeConflictRefusal}. */
const UpgradeConflictRefusalSchema = v.object({
  kind: v.literal("upgrade-conflict"),
  message: v.string(),
});

/** A refusal of an upgrade while another one runs or an automatic upgrade is pending. */
export type UpgradeConflictRefusal = v.InferOutput<
  typeof UpgradeConflictRefusalSchema
>;

/** The refusals of an upgrade preview, by `kind`. */
export const UpgradePreviewRefusalSchema = v.variant("kind", [
  AlreadyCurrentRefusalSchema,
  InProgressRefusalSchema,
  NotAssociatedRefusalSchema,
  NotInstalledRefusalSchema,
  PlanBlockedRefusalSchema,
  UpgradeConflictRefusalSchema,
]);

/** The refusals of an upgrade start, by `kind`. */
export const UpgradeStartRefusalSchema = v.variant("kind", [
  ...UpgradePreviewRefusalSchema.options,
  MissingRequiredConfigurationRefusalSchema,
  StalePlanRefusalSchema,
]);

/**
 * How a preview of an upgrade ended: the plan with its validation (`planned`), or a refusal whose
 * `kind` tells why there is no plan.
 */
export type UpgradePreviewOutcome =
  | { kind: "planned"; preview: PlanPreview }
  | v.InferOutput<typeof UpgradePreviewRefusalSchema>;

/**
 * How a start of an upgrade ended: the new run (`started`), or a refusal whose `kind` tells why.
 */
export type UpgradeStartOutcome =
  | { kind: "started"; run: RunStatus }
  | v.InferOutput<typeof UpgradeStartRefusalSchema>;
