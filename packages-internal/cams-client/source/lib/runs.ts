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
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";

import { CamsClientError } from "#lib/errors";
import { parseBody, readBody, send } from "#lib/response";
import { RunParamsSchema, RunStatusSchema } from "#lib/schema";

import type { Options } from "ky";
import type { ErrorAnswer } from "#lib/answer";
import type { CamsHttpClient } from "#lib/http-client";
import type { RunParams, RunStatus } from "#lib/schema";

/** How many retryable failures in a row following a run allows before it stops. */
export const DEFAULT_MAX_CONSECUTIVE_FAILURES = 10;

/** The default milliseconds between two syncs of a followed run. */
const POLL_INTERVAL_MS = 2000;

/**
 * The options of a function that follows a run: the request options of each sync, which carry the
 * signal that stops following, and how to poll.
 */
export type FollowRunOptions = Options & {
  /**
   * The milliseconds to wait between two syncs of the run.
   *
   * @default 2000
   */
  pollInterval?: number;

  /**
   * How many retryable failures in a row following allows before it stops with the last one.
   *
   * @default {@link DEFAULT_MAX_CONSECUTIVE_FAILURES}
   */
  maxConsecutiveFailures?: number;

  /**
   * Called with each failure that following syncs again after, and how many syncs in a row have
   * failed so far, counting this one.
   */
  onRetry?: (error: CamsClientError, failures: number) => void;
};

/** Waits for the given milliseconds, or rejects with the reason of the signal once it aborts. */
async function wait(ms: number, signal: AbortSignal | null | undefined) {
  await new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();

    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Whether the run will not change anymore: it succeeded or failed. */
export function isRunFinished(run: RunStatus) {
  return run.status === "succeeded" || run.status === "failed";
}

/**
 * Reads the run that a 409 `attempt-not-open` carries.
 *
 * @param answer - The error answer of a sync.
 *
 * @returns The run, or `undefined` for any other answer.
 * @throws A {@link CamsClientError} If the run does not have the expected shape.
 */
function readRunNotOpen(answer: ErrorAnswer) {
  const isRunNotOpen =
    answer.status === HTTP_CONFLICT &&
    answer.code === "attempt-not-open" &&
    answer.body.attempt !== undefined;

  return isRunNotOpen
    ? parseBody(RunStatusSchema, answer.body.attempt)
    : undefined;
}

/**
 * Builds the functions that sync, follow and read the runs of a lifecycle operation, with the
 * endpoint signature `(httpClient, params, options)`.
 *
 * @param operation - The path segment of the operation under an extension, such as `upgrades`.
 */
export function createRunEndpoints(
  operation: "installation" | "uninstallation" | "upgrades",
) {
  function pathOf(params: RunParams) {
    const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);
    return `v1/extensions/${encodeURIComponent(extensionId)}/${operation}/${encodeURIComponent(runId)}`;
  }

  async function syncRun(
    httpClient: CamsHttpClient,
    params: RunParams,
    fetchOptions?: Options,
  ): Promise<RunStatus> {
    return await send(
      httpClient.post(`${pathOf(params)}/sync`, { ...fetchOptions, retry: 0 }),
      (response) => readBody(RunStatusSchema, response),
      readRunNotOpen,
    );
  }

  async function* followRun(
    httpClient: CamsHttpClient,
    params: RunParams,
    options: FollowRunOptions = {},
  ): AsyncGenerator<RunStatus, void> {
    const {
      pollInterval = POLL_INTERVAL_MS,
      maxConsecutiveFailures = DEFAULT_MAX_CONSECUTIVE_FAILURES,
      onRetry,
      ...fetchOptions
    } = options;
    const { signal } = fetchOptions;
    let failures = 0;

    // biome-ignore lint/suspicious/noUnnecessaryConditions: The loop ends with a return or a throw.
    while (true) {
      try {
        // biome-ignore lint/performance/noAwaitInLoops: Each sync waits for the previous one.
        const run = await syncRun(httpClient, params, fetchOptions);
        failures = 0;
        yield run;

        if (isRunFinished(run)) {
          return;
        }
      } catch (error) {
        signal?.throwIfAborted();
        failures += 1;

        if (
          !(error instanceof CamsClientError && error.retryable) ||
          failures >= maxConsecutiveFailures
        ) {
          throw error;
        }

        onRetry?.(error, failures);
      }

      await wait(pollInterval, signal);
    }
  }

  async function getRun(
    httpClient: CamsHttpClient,
    params: RunParams,
    fetchOptions?: Options,
  ): Promise<RunStatus> {
    return await send(
      httpClient.get(pathOf(params), fetchOptions),
      (response) => readBody(RunStatusSchema, response),
    );
  }

  return { followRun, getRun, syncRun };
}
