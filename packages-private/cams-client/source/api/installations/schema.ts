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

import { PlanSchema, RunStatusSchema, ValidationSchema } from "#lib/schema";

/** The plan of an installation with its validation, or only the validation of an app without plans. */
export const InstallationPreviewSchema = v.object({
  ...ValidationSchema.entries,
  plan: v.optional(PlanSchema),
});

/** The run of an installation started without a plan. */
export const InstallationStartedSchema = v.object({
  installation: RunStatusSchema,
});
