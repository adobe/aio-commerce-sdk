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

import { HTTP_CONFLICT } from "@adobe/aio-commerce-lib-core/responses";
import * as v from "valibot";

import { parseBody, readBody } from "#lib/response";
import {
  PlanningIssueSchema,
  PlanPreviewSchema,
  RunStatusSchema,
} from "#lib/schema";

import type { ErrorAnswer } from "#lib/answer";
import type { CamsClientError } from "#lib/errors";

/** The codes of the refusals of an upgrade preview. */
export const UPGRADE_PREVIEW_REFUSALS = [
  "already-current",
  "in-progress",
  "not-associated",
  "not-installed",
  "plan-blocked",
  "upgrade-conflict",
] as const;

/** The codes of the refusals of an upgrade start. */
export const UPGRADE_START_REFUSALS = [
  ...UPGRADE_PREVIEW_REFUSALS,
  "missing-required-configuration",
  "stale-plan",
] as const;

/** The codes of the refusals of an installation preview. */
export const INSTALLATION_PREVIEW_REFUSALS = [
  "already-current",
  "in-progress",
  "not-associated",
  "not-installable",
  "plan-blocked",
] as const;

/** The codes of the refusals of an installation start. */
export const INSTALLATION_START_REFUSALS = [
  ...INSTALLATION_PREVIEW_REFUSALS,
  "missing-required-configuration",
  "stale-plan",
] as const;

/** The codes of the refusals of an uninstallation preview. */
export const UNINSTALLATION_PREVIEW_REFUSALS = [
  "in-progress",
  "not-associated",
  "plan-blocked",
] as const;

/** The codes of the refusals of an uninstallation start. */
export const UNINSTALLATION_START_REFUSALS = [
  ...UNINSTALLATION_PREVIEW_REFUSALS,
  "not-installed",
  "nothing-to-uninstall",
  "stale-plan",
] as const;

/** The codes of the refusals of an association. */
export const ASSOCIATION_REFUSALS = [
  "duplicate-association",
  "workspace-already-associated",
] as const;

/** The codes of the refusals of an unassociation. */
export const UNASSOCIATION_REFUSALS = [
  "in-progress",
  "uninstall-required",
] as const;

/** The codes of the refusals of an update of an extension. */
export const UPDATE_REFUSALS = ["stale-config"] as const;

/** What the answers of the refusals with these codes carry besides the message. */
const REFUSAL_DETAILS = {
  "duplicate-association": v.object({
    divergent: v.optional(v.boolean(), false),
    existingId: v.optional(v.string()),
  }),
  "in-progress": v.pipe(
    v.object({
      attempt: v.optional(v.fallback(v.nullable(RunStatusSchema), null), null),
    }),
    v.transform(({ attempt }) => ({ run: attempt })),
  ),
  "missing-required-configuration": v.object({
    fields: v.optional(v.array(v.string()), []),
  }),
  "plan-blocked": v.object({ issues: v.array(PlanningIssueSchema) }),
  "workspace-already-associated": v.object({
    commerceId: v.string(),
    existingId: v.string(),
  }),
};

/** What the answer of a refusal with the code carries besides the message. */
type RefusalDetails<TCode extends string> =
  TCode extends keyof typeof REFUSAL_DETAILS
    ? v.InferOutput<(typeof REFUSAL_DETAILS)[TCode]>
    : unknown;

/**
 * A documented refusal of CAMS or of the app: `kind` is its code and `message` tells why. An
 * `in-progress` refusal carries the open `run` when the app named it, a `plan-blocked` one the
 * blocking `issues`, and a `missing-required-configuration` one the `fields` to set.
 */
export type Refusal<TCode extends string> = TCode extends string
  ? { kind: TCode; message: string } & RefusalDetails<TCode>
  : never;

/**
 * Reads an error answer as one of the given refusals.
 *
 * @returns The refusal, or `undefined` when the answer has none of the codes.
 * @throws A {@link CamsClientError} If the refusal does not carry what its code needs.
 */
export function readRefusal<const TCode extends string>(
  answer: ErrorAnswer,
  codes: readonly TCode[],
): Refusal<TCode> | undefined {
  const code = codes.find((known) => known === answer.code);

  if (code === undefined) {
    return undefined;
  }

  const schema = Object.entries(REFUSAL_DETAILS).find(
    ([known]) => known === code,
  )?.[1];

  const details = schema === undefined ? {} : parseBody(schema, answer.body);

  // SAFETY: `details` was parsed with the schema of `code`, which is what Refusal<TCode> carries
  // for it. TypeScript can't relate the parsed value to the conditional type.
  return { ...details, kind: code, message: answer.message } as Refusal<TCode>;
}

/**
 * Reads the run that a 409 `attempt-not-open` carries.
 *
 * @returns The run, or `undefined` for any other answer.
 * @throws A {@link CamsClientError} If the run does not have the expected shape.
 */
export function readRunNotOpen(answer: ErrorAnswer) {
  const isRunNotOpen =
    answer.status === HTTP_CONFLICT &&
    answer.code === "attempt-not-open" &&
    answer.body.attempt !== undefined;

  return isRunNotOpen
    ? parseBody(RunStatusSchema, answer.body.attempt)
    : undefined;
}

/** Reads the plan of a preview. */
export async function readPlanned(response: Response) {
  return {
    kind: "planned" as const,
    preview: await readBody(PlanPreviewSchema, response),
  };
}

/** Reads the run of a start. */
export async function readStarted(response: Response) {
  return {
    kind: "started" as const,
    run: await readBody(RunStatusSchema, response),
  };
}
