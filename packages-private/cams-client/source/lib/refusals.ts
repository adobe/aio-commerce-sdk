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

import { parseBody } from "#lib/response";
import { PlanningIssueSchema, RunStatusSchema } from "#lib/schema";

import type { UnassociationRefusalSchema } from "#api/extensions/schema";
import type { InstallationStartRefusalSchema } from "#api/installation/schema";
import type { UninstallationStartRefusalSchema } from "#api/uninstallation/schema";
import type { UpgradeStartRefusalSchema } from "#api/upgrades/schema";
import type { ErrorAnswer } from "#lib/answer";
import type { CamsClientError } from "#lib/errors";

/** The app is already at the version the operation would reach. */
export const AlreadyCurrentRefusalSchema = v.object({
  kind: v.literal("already-current"),
  message: v.string(),
});

/** Another run is open. It carries the open `run` when the app named it, else `null`. */
export const InProgressRefusalSchema = v.object({
  kind: v.literal("in-progress"),
  message: v.string(),
  run: v.fallback(v.nullable(RunStatusSchema), null),
});

/** The configuration lacks required values. It carries the `fields` to set. */
export const MissingRequiredConfigurationRefusalSchema = v.object({
  fields: v.array(v.string()),
  kind: v.literal("missing-required-configuration"),
  message: v.string(),
});

/** The app is not associated with the Commerce instance. */
export const NotAssociatedRefusalSchema = v.object({
  kind: v.literal("not-associated"),
  message: v.string(),
});

/** The app is not installed on the Commerce instance. */
export const NotInstalledRefusalSchema = v.object({
  kind: v.literal("not-installed"),
  message: v.string(),
});

/** Planning found blocking issues. It carries the `issues`. */
export const PlanBlockedRefusalSchema = v.object({
  issues: v.array(PlanningIssueSchema),
  kind: v.literal("plan-blocked"),
  message: v.string(),
});

/** The plan to start is no longer the pending one. */
export const StalePlanRefusalSchema = v.object({
  kind: v.literal("stale-plan"),
  message: v.string(),
});

/** A refusal that another run is open. */
export type InProgressRefusal = v.InferOutput<typeof InProgressRefusalSchema>;

/**
 * A refusal of a lifecycle call: a preview or a start of an installation, an uninstallation or an
 * upgrade, or the unassociation of an extension.
 */
export type LifecycleRefusal =
  | v.InferOutput<typeof InstallationStartRefusalSchema>
  | v.InferOutput<typeof UninstallationStartRefusalSchema>
  | v.InferOutput<typeof UpgradeStartRefusalSchema>
  | v.InferOutput<typeof UnassociationRefusalSchema>;

/** A refusal: an object whose `kind` is one code of CAMS. */
type RefusalSchema = v.ObjectSchema<
  { kind: v.LiteralSchema<string, undefined> } & v.ObjectEntries,
  undefined
>;

/**
 * Reads an error answer as one of the refusals of a variant on `kind`: its code becomes the
 * `kind`, and the answer's message its `message`.
 *
 * @param answer - The error answer.
 * @param refusals - The variant of the refusals that the call documents.
 *
 * @returns The refusal, or `undefined` when the answer has none of their codes.
 * @throws A {@link CamsClientError} If the refusal does not carry what its code needs.
 */
export function readRefusal<
  TSchema extends v.VariantSchema<"kind", RefusalSchema[], undefined>,
>(answer: ErrorAnswer, refusals: TSchema): v.InferOutput<TSchema> | undefined {
  const codes = refusals.options.map((refusal) => refusal.entries.kind.literal);

  if (answer.code === undefined || !codes.includes(answer.code)) {
    return undefined;
  }

  // CAMS names the run of a refusal `attempt`.
  return parseBody(refusals, {
    ...answer.body,
    kind: answer.code,
    message: answer.message,
    run: answer.body.attempt,
  });
}
