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

import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";

import { CamsClientError } from "#lib/errors";
import { readRunNotOpen } from "#lib/outcomes";
import { runPath } from "#lib/paths";
import { readBody, send } from "#lib/response";
import { RunParamsSchema, RunStatusSchema } from "#lib/schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsHttpClient } from "#lib/http-client";
import type { RunParams, RunStatus } from "#lib/schema";

/** How many syncs in a row may fail in a way that can pass before following a run stops. */
export const DEFAULT_MAX_CONSECUTIVE_FAILURES = 10;

/** The options of a function that follows a run. */
export type FollowRunOptions = Options & {
  /**
   * The milliseconds to wait between two syncs of the run.
   * @default 2000
   */
  pollInterval?: number;

  /**
   * How many syncs in a row may fail in a way that can pass before following stops with the last
   * failure.
   * @default 10
   */
  maxConsecutiveFailures?: number;

  /** Called with each failure that following syncs again after. */
  onRetry?: (error: CamsClientError) => void;
};

const POLL_INTERVAL_MS = 2000;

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

/** Reads the status of a run. */
async function readRun(response: Response) {
  return await readBody(RunStatusSchema, response);
}

/**
 * Syncs a run until it succeeds or fails and yields its status after each sync. A failure that can
 * pass, such as a timeout or a 503, is synced again after the poll interval, until too many syncs
 * in a row failed.
 *
 * @param sync - Syncs the run once with the given request options.
 * @param options - The request options, which carry the signal that stops following, and how to
 * poll.
 */
async function* pollRun(
  sync: (fetchOptions: Options) => Promise<RunStatus>,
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
    let run: RunStatus | undefined;

    try {
      // biome-ignore lint/performance/noAwaitInLoops: Each sync waits for the previous one.
      run = await sync(fetchOptions);

      failures = 0;
    } catch (error) {
      signal?.throwIfAborted();

      if (!(error instanceof CamsClientError && error.retryable)) {
        throw error;
      }

      failures += 1;

      if (failures >= maxConsecutiveFailures) {
        throw error;
      }

      onRetry?.(error);
    }

    if (run) {
      yield run;

      if (isRunFinished(run)) {
        return;
      }
    }

    await wait(pollInterval, signal);
  }
}

/**
 * Builds the functions that sync, follow and read the runs of a lifecycle operation. Each takes the
 * {@link CamsHttpClient}, the extension and the run, and the request options.
 *
 * @param operationPath - Builds the path of the operation for an extension.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a request fails, for example with `attempt-not-found`. While
 * following, only a failure that repeating cannot fix, or the last of too many in a row.
 * @throws The reason of the signal, once it aborts.
 */
export function createRunEndpoints(
  operationPath: (extensionId: string) => string,
) {
  function pathOf(params: RunParams) {
    const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

    return runPath(operationPath(extensionId), runId);
  }

  async function syncRun(
    httpClient: CamsHttpClient,
    params: RunParams,
    fetchOptions?: Options,
  ): Promise<RunStatus> {
    return await send(
      httpClient.config.commerceInstance?.env,
      httpClient.post(`${pathOf(params)}/sync`, { ...fetchOptions, retry: 0 }),
      readRun,
      readRunNotOpen,
    );
  }

  function followRun(
    httpClient: CamsHttpClient,
    params: RunParams,
    options?: FollowRunOptions,
  ): AsyncGenerator<RunStatus, void> {
    return pollRun(
      async (fetchOptions) => await syncRun(httpClient, params, fetchOptions),
      options,
    );
  }

  async function getRun(
    httpClient: CamsHttpClient,
    params: RunParams,
    fetchOptions?: Options,
  ): Promise<RunStatus> {
    return await send(
      httpClient.config.commerceInstance?.env,
      httpClient.get(pathOf(params), fetchOptions),
      readRun,
    );
  }

  return { followRun, getRun, syncRun };
}
