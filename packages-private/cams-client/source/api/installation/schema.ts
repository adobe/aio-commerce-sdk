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
  PlanBlockedRefusalSchema,
  StalePlanRefusalSchema,
} from "#lib/refusals";
import { PlanSchema, RunStatusSchema, ValidationSchema } from "#lib/schema";

import type { Extension } from "#api/extensions/schema";
import type { PlanPreview, RunStatus, Validation } from "#lib/schema";

/** The answer to an installation started without a plan, with the run under `installation`. */
export const InstallationRunSchema = v.object({
  installation: RunStatusSchema,
});

/** The answer to a preview: the validation, with the plan of an app that has lifecycle plans. */
export const InstallationPreviewSchema = v.object({
  ...ValidationSchema.entries,
  plan: v.optional(PlanSchema),
});

/** The schema of {@link NotInstallableRefusal}. */
const NotInstallableRefusalSchema = v.object({
  kind: v.literal("not-installable"),
  message: v.string(),
});

/** A refusal of an installation of an app that is installed, or in a state that allows none. */
export type NotInstallableRefusal = v.InferOutput<
  typeof NotInstallableRefusalSchema
>;

/** The refusals of an installation preview, by `kind`. */
export const InstallationPreviewRefusalSchema = v.variant("kind", [
  AlreadyCurrentRefusalSchema,
  InProgressRefusalSchema,
  NotAssociatedRefusalSchema,
  NotInstallableRefusalSchema,
  PlanBlockedRefusalSchema,
]);

/** The refusals of an installation start, by `kind`. */
export const InstallationStartRefusalSchema = v.variant("kind", [
  ...InstallationPreviewRefusalSchema.options,
  MissingRequiredConfigurationRefusalSchema,
  StalePlanRefusalSchema,
]);

/**
 * How a preview of an installation ended: the plan with its validation (`planned`), or why there is
 * no plan. An app without lifecycle plans answers with its validation (`validated`), or with
 * nothing
 * (`no-plan`) when it has no validation either. A refusal's `kind` tells why CAMS or the app
 * refused.
 */
export type InstallationPreviewOutcome =
  | { kind: "planned"; preview: PlanPreview }
  | { kind: "validated"; validation: Validation }
  | { kind: "no-plan" }
  | v.InferOutput<typeof InstallationPreviewRefusalSchema>;

/**
 * How a start of an installation ended: the new run (`started`), the extension when a start without
 * a plan had nothing to run (`installed`), or a refusal whose `kind` tells why.
 */
export type InstallationStartOutcome =
  | { kind: "started"; run: RunStatus }
  | { kind: "installed"; extension: Extension }
  | v.InferOutput<typeof InstallationStartRefusalSchema>;
