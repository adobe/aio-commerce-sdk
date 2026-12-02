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

import { stripVTControlCharacters } from "node:util";

import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { describe, expect, test, vi } from "vitest";

import {
  describeOutcome,
  whenStatusChanges,
} from "#deprecated/commands/upgrade/poll";

import type { RunStatus } from "@aio-commerce-sdk/cams-client";
import type { PollResult } from "#deprecated/commands/upgrade/poll";

function status(
  value: RunStatus["status"],
  extra: Partial<RunStatus> = {},
): RunStatus {
  return { id: "run-1", status: value, ...extra };
}

const unreachable = () => new CamsClientError("down", { retryable: true });

describe(whenStatusChanges, () => {
  test("reports an unsettled status once, until it changes, and never a settled one", () => {
    const report = vi.fn<(status: RunStatus) => void>();
    const onStatus = whenStatusChanges(report);

    for (const value of [
      "pending",
      "pending",
      "in-progress",
      "in-progress",
      "succeeded",
      "failed",
    ] as const) {
      onStatus(status(value));
    }

    expect(report.mock.calls.map(([answer]) => answer.status)).toEqual([
      "pending",
      "in-progress",
    ]);
  });
});

describe(describeOutcome, () => {
  const CHECK = "Check it later with upgrade status run-1.";
  const finished = (
    value: RunStatus["status"],
    extra?: Partial<RunStatus>,
  ): PollResult => ({ kind: "finished", status: status(value, extra) });

  test.each([
    [
      "a failed read",
      { error: new Error("Token refused"), kind: "failed" },
      `Could not read the status of the app upgrade (run run-1): Token refused. ${CHECK}`,
      false,
    ],
    [
      "an unreachable service",
      { error: unreachable(), kind: "unreachable" },
      `Stopped following the app upgrade (run run-1): the service did not answer 10 times in a row. ${CHECK}`,
      false,
    ],
    [
      "a success with its version",
      finished("succeeded", {
        result: { appVersion: "2.0.0", snapshotId: "s" },
      }),
      "App upgrade completed. The app is now at version 2.0.0.",
      true,
    ],
    [
      "a success without a result",
      finished("succeeded", { result: null }),
      "App upgrade completed.",
      true,
    ],
    [
      "a failure with a message and an execution activation",
      finished("failed", {
        activations: { execution: "act-1" },
        error: { key: "K", message: "No" },
      }),
      "App upgrade failed (run run-1, execution activation act-1): No",
      false,
    ],
    [
      "a failure with only a key",
      finished("failed", { error: { key: "LIFECYCLE_ATTEMPT_EXPIRED" } }),
      "App upgrade failed (run run-1): LIFECYCLE_ATTEMPT_EXPIRED",
      false,
    ],
    [
      "a failure without a reason",
      finished("failed"),
      "App upgrade failed (run run-1): No reason was given",
      false,
    ],
  ] as [string, PollResult, string, boolean][])(
    "describes %s",
    (_, result, message, succeeded) => {
      const outcome = describeOutcome(result, "run-1");

      expect({
        ...outcome,
        message: stripVTControlCharacters(outcome.message),
      }).toEqual({ message, succeeded });
    },
  );
});
