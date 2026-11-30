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

/** The statuses a lifecycle run and each of its steps can have. */
export const RUN_STATUSES = [
  "pending",
  "in-progress",
  "succeeded",
  "failed",
] as const;

/** The lifecycle operations a plan or a run can carry out. */
export const LIFECYCLE_OPERATIONS = [
  "install",
  "uninstall",
  "upgrade",
] as const;

/** The parameters of the calls that act on one extension. */
export const ExtensionParamsSchema = v.object({
  extensionId: nonEmptyStringValueSchema("extensionId"),
});

/** The parameters of the calls that act on one lifecycle run of an extension. */
export const RunParamsSchema = v.object({
  ...ExtensionParamsSchema.entries,
  runId: nonEmptyStringValueSchema("runId"),
});

/**
 * The parameters to start a lifecycle operation, with the plan to run. Without a `planId`, CAMS
 * starts the operation the way it did before the app had a lifecycle API.
 */
export const StartParamsSchema = v.object({
  ...ExtensionParamsSchema.entries,
  planId: v.optional(nonEmptyStringValueSchema("planId")),
});

/** The parameters to start a planned lifecycle operation. */
export const PlannedStartParamsSchema = v.object({
  ...ExtensionParamsSchema.entries,
  planId: nonEmptyStringValueSchema("planId"),
});

/** The parameters of the calls that act on one extension. */
export type ExtensionParams = v.InferInput<typeof ExtensionParamsSchema>;

/** The parameters of the calls that act on one lifecycle run of an extension. */
export type RunParams = v.InferInput<typeof RunParamsSchema>;

/**
 * The parameters to start a lifecycle operation, with the plan to run. Without a `planId`, CAMS
 * starts the operation the way it did before the app had a lifecycle API.
 */
export type StartParams = v.InferInput<typeof StartParamsSchema>;

/** The parameters to start a planned lifecycle operation. */
export type PlannedStartParams = v.InferInput<typeof PlannedStartParamsSchema>;

/** An issue that planning a lifecycle operation found. */
export const PlanningIssueSchema = v.looseObject({
  blocking: v.boolean(),
  code: v.string(),
  domain: v.optional(v.string()),
  message: v.string(),
  path: v.optional(v.array(v.string())),
  severity: v.optional(v.picklist(["error", "warning", "info"])),
});

/** A plan for review, as the app returns it through CAMS. */
export const PlanSchema = v.looseObject({
  id: v.string(),
  issues: v.array(PlanningIssueSchema),
  operation: v.string(),
  sourceVersion: v.optional(v.nullable(v.string())),
  targetVersion: v.optional(v.nullable(v.string())),
});

/** An issue that the validation of an app found. */
const ValidationIssueSchema = v.object({
  code: v.string(),
  details: v.optional(v.unknown()),
  message: v.string(),
  severity: v.string(),
});

/** The input of {@link StepResultSchema}, which is recursive. */
type StepResultInput = {
  children: StepResultInput[];
  issues: v.InferInput<typeof ValidationIssueSchema>[];
  meta?: { description?: string | null; label?: string | null } | null;
  name: string;
  path: string[];
};

/** The output of {@link StepResultSchema}, which is recursive. */
type StepResultOutput = {
  children: StepResultOutput[];
  issues: v.InferOutput<typeof ValidationIssueSchema>[];
  meta?: { description?: string | null; label?: string | null } | null;
  name: string;
  path: string[];
};

/** The validation result of one step of an installation and of its children. */
const StepResultSchema: v.GenericSchema<StepResultInput, StepResultOutput> =
  v.object({
    children: v.array(v.lazy(() => StepResultSchema)),
    issues: v.array(ValidationIssueSchema),
    meta: v.nullish(
      v.object({
        description: v.nullish(v.string()),
        label: v.nullish(v.string()),
      }),
    ),
    name: v.string(),
    path: v.array(v.string()),
  });

/** The validation of an installation, as the app returns it through CAMS. */
export const ValidationSchema = v.object({
  result: StepResultSchema,
  summary: v.object({
    errors: v.number(),
    totalIssues: v.number(),
    warnings: v.number(),
  }),
  valid: v.boolean(),
});

/** A plan for review together with its validation. */
export const PlanPreviewSchema = v.object({
  ...ValidationSchema.entries,
  plan: PlanSchema,
});

/** The input of {@link RunStepSchema}, which is recursive. */
type RunStepInput = {
  children?: RunStepInput[] | null;
  id: string;
  meta?: { description?: string | null; label?: string | null } | null;
  name: string;
  path: string[];
  status: (typeof RUN_STATUSES)[number];
};

/** One step of a lifecycle run and its children. */
const RunStepSchema: v.GenericSchema<RunStepInput> = v.object({
  children: v.nullish(v.array(v.lazy(() => RunStepSchema))),
  id: v.string(),
  meta: v.nullish(
    v.object({
      description: v.nullish(v.string()),
      label: v.nullish(v.string()),
    }),
  ),
  name: v.string(),
  path: v.array(v.string()),
  status: v.picklist(RUN_STATUSES),
});

/** The status of a lifecycle run: an installation, an uninstallation or an upgrade. */
export const RunStatusSchema = v.object({
  activations: v.nullish(
    v.object({
      execution: v.optional(v.string()),
      start: v.optional(v.string()),
    }),
  ),
  completedAt: v.nullish(v.string()),
  data: v.optional(v.unknown()),
  error: v.nullish(
    v.object({
      key: v.string(),
      message: v.nullish(v.string()),
      path: v.nullish(v.array(v.string())),
      payload: v.optional(v.unknown()),
    }),
  ),
  executionDeadline: v.nullish(v.string()),
  id: v.string(),
  operation: v.nullish(v.picklist(LIFECYCLE_OPERATIONS)),
  plan: v.nullish(PlanSchema),
  planDiff: v.optional(v.unknown()),
  planId: v.nullish(v.string()),
  previousAttemptId: v.nullish(v.string()),
  previousPlanId: v.nullish(v.string()),
  result: v.nullish(
    v.object({ appVersion: v.string(), snapshotId: v.string() }),
  ),
  startedAt: v.nullish(v.string()),
  status: v.picklist(RUN_STATUSES),
  step: v.nullish(RunStepSchema),
  targetConfig: v.optional(v.unknown()),
});

/** An issue that planning a lifecycle operation found. */
export type PlanningIssue = v.InferOutput<typeof PlanningIssueSchema>;

/** A plan for review, as the app returns it through CAMS. */
export type Plan = v.InferOutput<typeof PlanSchema>;

/** The validation of an installation. */
export type Validation = v.InferOutput<typeof ValidationSchema>;

/** A plan for review together with its validation. */
export type PlanPreview = v.InferOutput<typeof PlanPreviewSchema>;

/** The status of a lifecycle run: an installation, an uninstallation or an upgrade. */
export type RunStatus = v.InferOutput<typeof RunStatusSchema>;
