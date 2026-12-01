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
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { colors } from "consola/utils";

import type {
  CamsInstanceApiClient,
  RunParams,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";

/**
 * How many transient failures in a row end the loop.
 *
 * The service marks an overdue attempt as failed, so a healthy service always ends the loop. This
 * limit is for the other case: without it, a service that stays down means polling forever.
 */
export const MAX_CONSECUTIVE_FAILURES = 10;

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

/** Whether the attempt will not change anymore. */
export function isSettled(status: RunStatus) {
  return status.status === "succeeded" || status.status === "failed";
}

/**
 * Syncs an upgrade run until it is settled.
 *
 * The loop keeps going through the failures that can pass, which are network failures and a 502 or
 * 503 from the service, and gives up after {@link MAX_CONSECUTIVE_FAILURES} of them in a row. Any
 * answer resets the count. Any other failure ends the loop at once, because repeating the request
 * cannot fix it, as with a refused token.
 */
export async function followUntilSettled(
  client: CamsInstanceApiClient,
  run: RunParams,
  handlers: FollowHandlers = {},
): Promise<PollResult> {
  const { onStatus, onRetry } = handlers;

  try {
    for await (const status of client.followUpgradeRun(run, {
      maxConsecutiveFailures: MAX_CONSECUTIVE_FAILURES,
      onRetry,
    })) {
      onStatus?.(status);
      if (isSettled(status)) {
        return { kind: "finished", status };
      }
    }
  } catch (error) {
    return error instanceof CamsClientError && error.retryable
      ? { error, kind: "unreachable" }
      : { error, kind: "failed" };
  }

  // followUpgradeRun ends only after it yields a settled run.
  throw new Error(`The upgrade run ${run.runId} ended without a final status.`);
}

/** Wraps a callback so that it runs once per change of an unsettled status, such as `pending` to `in-progress`. */
export function whenStatusChanges(report: (status: RunStatus) => void) {
  let previous: RunStatus["status"] | undefined;

  return (status: RunStatus) => {
    if (!isSettled(status) && status.status !== previous) {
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
      message: `Stopped following the app upgrade (run ${colors.cyan(runId)}): the service did not answer ${colors.yellow(MAX_CONSECUTIVE_FAILURES)} times in a row. ${check}`,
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
