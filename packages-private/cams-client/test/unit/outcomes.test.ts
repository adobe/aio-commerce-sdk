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
import { describe, expect, test } from "vitest";

import { AssociationRefusalSchema } from "#api/association/schema";
import { CamsClientError } from "#lib/errors";
import {
  InProgressRefusalSchema,
  MissingRequiredConfigurationRefusalSchema,
  PlanBlockedRefusalSchema,
  readRefusal,
  StalePlanRefusalSchema,
} from "#lib/refusals";
import { BLOCKING_ISSUE, RUN } from "#test/fixtures/responses";

import type { ErrorAnswer } from "#lib/answer";

const REFUSALS = v.variant("kind", [
  ...AssociationRefusalSchema.options,
  InProgressRefusalSchema,
  MissingRequiredConfigurationRefusalSchema,
  PlanBlockedRefusalSchema,
  StalePlanRefusalSchema,
]);

function refused(code: string, details: Record<string, unknown> = {}) {
  return {
    body: { code, message: "Refused", ...details },
    code,
    message: "Refused",
    origin: "app",
    retryable: false,
    status: 409,
  } satisfies ErrorAnswer;
}

describe(readRefusal, () => {
  test.each([
    ["a code without details", refused("stale-plan"), { kind: "stale-plan" }],
    [
      "in-progress with the run the app names",
      refused("in-progress", { attempt: RUN }),
      { kind: "in-progress", run: RUN },
    ],
    [
      "in-progress without a run",
      refused("in-progress"),
      { kind: "in-progress", run: null },
    ],
    [
      "in-progress with a run it cannot read",
      refused("in-progress", { attempt: { id: 1 } }),
      { kind: "in-progress", run: null },
    ],
    [
      "plan-blocked with its issues",
      refused("plan-blocked", { issues: [BLOCKING_ISSUE] }),
      { issues: [BLOCKING_ISSUE], kind: "plan-blocked" },
    ],
    [
      "duplicate-association with the association that exists",
      refused("duplicate-association", {
        divergent: true,
        existingId: "ext-1",
      }),
      { divergent: true, existingId: "ext-1", kind: "duplicate-association" },
    ],
    [
      "duplicate-association from a concurrent create, without the association",
      refused("duplicate-association", { divergent: true }),
      { divergent: true, kind: "duplicate-association" },
    ],
  ])("reads %s", (_, answer, expected) => {
    expect(readRefusal(answer, REFUSALS)).toEqual({
      message: "Refused",
      ...expected,
    });
  });

  test("returns nothing for a code that is not among the given ones", () => {
    expect(readRefusal(refused("not-installed"), REFUSALS)).toBeUndefined();
  });

  test.each([
    ["plan-blocked without its issues", refused("plan-blocked")],
    [
      "missing-required-configuration without its fields",
      refused("missing-required-configuration"),
    ],
    [
      "duplicate-association without the divergent flag",
      refused("duplicate-association", { existingId: "ext-1" }),
    ],
  ])("throws for %s", (_, answer) => {
    expect(() => readRefusal(answer, REFUSALS)).toThrow(CamsClientError);
  });
});
