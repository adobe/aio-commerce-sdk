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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import {
  CamsClientError,
  DEFAULT_MAX_CONSECUTIVE_FAILURES,
  isRunFinished,
} from "@aio-commerce-sdk/cams-client";
import { colors } from "consola/utils";

import type {
  CamsInstanceApiClient,
  RunParams,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";

/** What {@link followUntilSettled} tells while it follows a run. */
export type FollowHandlers = {
  /** Called with each answer. */
  onStatus?: (status: RunStatus) => void;

  /** Called with each failure that the loop keeps polling through. */
  onRetry?: (error: CamsClientError) => void;
};

/** How a poll loop ended. */
export type PollResult =
  | { kind: "finished"; status: RunStatus }
  | { kind: "unreachable"; error: CamsClientError }
  | { kind: "failed"; error: unknown };

/**
 * Syncs an upgrade run until it is settled. Retryable failures are retried up to
 * {@link DEFAULT_MAX_CONSECUTIVE_FAILURES} times in a row; any other failure ends the loop.
 *
 * @param client - The CAMS client of the Commerce instance.
 * @param run - The extension and the run to follow.
 * @param handlers - What to call with each answer and each retry.
 *
 * @returns How following ended: `finished` with the final status, `unreachable` after too many
 * retryable failures in a row, or `failed` with any other failure.
 */
export async function followUntilSettled(
  client: CamsInstanceApiClient,
  run: RunParams,
  handlers: FollowHandlers = {},
): Promise<PollResult> {
  const { onStatus, onRetry } = handlers;

  try {
    for await (const status of client.followUpgradeRun(run, { onRetry })) {
      onStatus?.(status);
      if (isRunFinished(status)) {
        return { kind: "finished", status };
      }
    }
  } catch (error) {
    return error instanceof CamsClientError && error.retryable
      ? { error, kind: "unreachable" }
      : { error, kind: "failed" };
  }

  throw new Error(`The upgrade run ${run.runId} ended without a final status.`);
}

/**
 * Wraps a callback so that it runs once per change of an unsettled status, such as `pending` to
 * `in-progress`.
 */
export function whenStatusChanges(report: (status: RunStatus) => void) {
  let previous: RunStatus["status"] | undefined;

  return (status: RunStatus) => {
    if (!isRunFinished(status) && status.status !== previous) {
      previous = status.status;
      report(status);
    }
  };
}

/**
 * Describes how polling a run ended.
 *
 * @param result - The result of the poll loop.
 * @param runId - The id of the run, which the user can check later with `upgrade status`.
 */
export function describeOutcome(result: PollResult, runId: string) {
  const check = `Check it later with ${colors.yellow(`upgrade status ${colors.cyan(runId)}`)}.`;

  if (result.kind === "failed") {
    const reason = stringifyError(result.error);
    return {
      message: `Could not read the status of the app upgrade (run ${colors.cyan(runId)}): ${reason}. ${check}`,
      succeeded: false,
    };
  }

  if (result.kind === "unreachable") {
    return {
      message: `Stopped following the app upgrade (run ${colors.cyan(runId)}): the service did not answer ${colors.yellow(DEFAULT_MAX_CONSECUTIVE_FAILURES)} times in a row. ${check}`,
      succeeded: false,
    };
  }

  const { status } = result;
  if (status.status === "succeeded") {
    return {
      message: status.result
        ? `App upgrade ${colors.greenBright("completed")}. The app is now at version ${colors.cyan(status.result.appVersion)}.`
        : `App upgrade ${colors.greenBright("completed")}.`,
      succeeded: true,
    };
  }

  const execution = status.activations?.execution;
  const activation = execution
    ? `, execution activation ${colors.cyan(execution)}`
    : "";

  const reason =
    status.error?.message ?? status.error?.key ?? "No reason was given";

  return {
    message: `App upgrade ${colors.redBright("failed")} (run ${colors.cyan(runId)}${activation}): ${reason}`,
    succeeded: false,
  };
}
