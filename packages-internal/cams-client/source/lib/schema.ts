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

/** The statuses a lifecycle run and each of its steps can have. */
const RUN_STATUSES = ["pending", "in-progress", "succeeded", "failed"] as const;

/** The lifecycle operations a plan or a run can carry out. */
export const LIFECYCLE_OPERATIONS = [
  "install",
  "uninstall",
  "upgrade",
] as const;

/** The schema of {@link ExtensionParams}. */
export const ExtensionParamsSchema = v.object({
  extensionId: nonEmptyStringValueSchema("extensionId"),
});

/** The schema of {@link RunParams}. */
export const RunParamsSchema = v.object({
  ...ExtensionParamsSchema.entries,
  runId: nonEmptyStringValueSchema("runId"),
});

/** The schema of {@link StartParams}. */
export const StartParamsSchema = v.object({
  ...ExtensionParamsSchema.entries,
  planId: v.optional(nonEmptyStringValueSchema("planId")),
});

/** The schema of {@link PlannedStartParams}. */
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

/** The severities of the issues that planning or validating a lifecycle operation finds. */
const ISSUE_SEVERITIES = ["error", "warning", "info"] as const;

/** The schema of {@link PlanningIssue}. */
export const PlanningIssueSchema = v.looseObject({
  blocking: v.boolean(),
  code: v.string(),
  domain: v.string(),
  message: v.string(),
  path: v.optional(v.array(v.string())),
  severity: v.optional(v.picklist(ISSUE_SEVERITIES)),
});

/** A text of an item's config, left out when it isn't a string. */
const ItemTextSchema = v.fallback(v.optional(v.string()), undefined);

/**
 * An item of the app config that an operation changes, such as a Commerce event. Operations of one
 * domain with the same `key` change the same item.
 */
const PlanItemRefSchema = v.looseObject({
  config: v.optional(
    v.looseObject({
      description: ItemTextSchema,
      label: ItemTextSchema,
      name: ItemTextSchema,
      title: ItemTextSchema,
    }),
  ),
  key: v.string(),
});

/**
 * An operation a plan runs: a change the app config asks for, or the cleanup of what drifted from it.
 * Plans stored by older versions of lib-app may lack `itemRefs`.
 */
const PlanOperationSchema = v.looseObject({
  itemRefs: v.optional(v.array(PlanItemRefSchema)),
  kind: v.optional(v.string()),
  label: v.string(),
  reason: v.picklist(["change", "drift"]),
});

/** The operations a plan runs in one domain of the app, such as its webhooks. */
const PlanDomainSchema = v.looseObject({
  operations: v.array(PlanOperationSchema),
  path: v.array(v.string()),
});

/** An operation of a plan, as a plan diff names it. */
const PlanOperationRefSchema = v.looseObject({
  id: v.string(),
  label: v.string(),
  path: v.array(v.string()),
});

/** How the plan of a run differs from the reviewed plan the run was started from. */
const PlanDiffSchema = v.looseObject({
  added: v.array(PlanOperationRefSchema),
  changed: v.array(PlanOperationRefSchema),
  dropped: v.array(PlanOperationRefSchema),
  reviewedPlanId: v.string(),
});

/** The schema of {@link Plan}. */
export const PlanSchema = v.looseObject({
  domains: v.array(PlanDomainSchema),
  id: v.string(),
  issues: v.array(PlanningIssueSchema),
  operation: v.picklist(LIFECYCLE_OPERATIONS),
  sourceVersion: v.nullable(v.string()),
  targetVersion: v.nullable(v.string()),
});

/** The label of a step and its description. */
const StepMetaSchema = v.object({
  description: v.nullish(v.string()),
  label: v.string(),
});

/** An issue that the validation of an app found. */
const ValidationIssueSchema = v.object({
  code: v.string(),
  details: v.optional(v.unknown()),
  message: v.string(),
  severity: v.picklist(ISSUE_SEVERITIES),
});

/** The type of {@link StepResultSchema}, which is recursive. */
export type StepResult = {
  children: StepResult[];
  issues: v.InferOutput<typeof ValidationIssueSchema>[];
  meta: v.InferOutput<typeof StepMetaSchema>;
  name: string;
  path: string[];
};

/** The validation result of one step of an installation and of its children. */
const StepResultSchema: v.GenericSchema<StepResult> = v.object({
  children: v.array(v.lazy(() => StepResultSchema)),
  issues: v.array(ValidationIssueSchema),
  meta: StepMetaSchema,
  name: v.string(),
  path: v.array(v.string()),
});

/** The schema of {@link Validation}. */
export const ValidationSchema = v.object({
  result: StepResultSchema,
  summary: v.object({
    errors: v.number(),
    totalIssues: v.number(),
    warnings: v.number(),
  }),
  valid: v.boolean(),
});

/** The schema of {@link PlanPreview}. */
export const PlanPreviewSchema = v.object({
  ...ValidationSchema.entries,
  plan: PlanSchema,
});

/** The input of {@link RunStepSchema}, which is recursive. */
export type RunStepInput = {
  children: RunStepInput[];
  id: string;
  meta: v.InferInput<typeof StepMetaSchema>;
  name: string;
  path: string[];
  status: (typeof RUN_STATUSES)[number];
};

/** One step of a lifecycle run and its children. */
const RunStepSchema: v.GenericSchema<RunStepInput> = v.object({
  children: v.array(v.lazy(() => RunStepSchema)),
  id: v.string(),
  meta: StepMetaSchema,
  name: v.string(),
  path: v.array(v.string()),
  status: v.picklist(RUN_STATUSES),
});

/** The schema of {@link RunStatus}. */
export const RunStatusSchema = v.object({
  activations: v.optional(
    v.object({
      execution: v.optional(v.string()),
      start: v.string(),
    }),
  ),
  completedAt: v.nullish(v.string()),
  data: v.optional(v.unknown()),
  error: v.nullish(
    v.object({
      key: v.string(),
      message: v.nullish(v.string()),
      path: v.array(v.string()),
      payload: v.optional(v.unknown()),
    }),
  ),
  executionDeadline: v.optional(v.string()),
  id: v.string(),
  operation: v.optional(v.picklist(LIFECYCLE_OPERATIONS)),
  plan: v.optional(PlanSchema),
  planDiff: v.nullish(PlanDiffSchema),
  planId: v.optional(v.string()),
  previousAttemptId: v.nullish(v.string()),
  previousPlanId: v.nullish(v.string()),
  result: v.nullish(
    v.object({ appVersion: v.string(), snapshotId: v.string() }),
  ),
  startedAt: v.string(),
  status: v.picklist(RUN_STATUSES),
  step: RunStepSchema,
  targetConfig: v.optional(v.unknown()),
});

/** A lifecycle operation that a plan or a run carries out. */
export type LifecycleOperation = (typeof LIFECYCLE_OPERATIONS)[number];

/** An issue that planning a lifecycle operation found. */
export type PlanningIssue = v.InferOutput<typeof PlanningIssueSchema>;

/** A plan for review, as the app returns it through CAMS. */
export type Plan = v.InferOutput<typeof PlanSchema>;

/** The validation of an installation, as the app returns it through CAMS. */
export type Validation = v.InferOutput<typeof ValidationSchema>;

/** A plan for review together with its validation. */
export type PlanPreview = v.InferOutput<typeof PlanPreviewSchema>;

/** The status of a lifecycle run: an installation, an uninstallation or an upgrade. */
export type RunStatus = v.InferOutput<typeof RunStatusSchema>;
