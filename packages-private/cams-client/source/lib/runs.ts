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

import { CamsClientError } from "#lib/errors";
import { readRunNotOpen } from "#lib/outcomes";
import { runPath } from "#lib/paths";
import { readBody, send } from "#lib/response";
import { RunStatusSchema } from "#lib/schema";

import type { Options } from "ky";
import type { CamsHttpClient } from "#lib/http-client";
import type { RunStatus } from "#lib/schema";

/** The options of a function that follows a run. */
export type FollowRunOptions = Options & {
  /**
   * The milliseconds to wait between two syncs of the run.
   * @default 2000
   */
  pollInterval?: number;
};

const POLL_INTERVAL_MS = 2000;

/** Waits for the given milliseconds, or rejects with the reason of the signal once it aborts. */
function wait(ms: number, signal: AbortSignal | null | undefined) {
  return new Promise<void>((resolve, reject) => {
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

/** Whether the run will not change anymore. */
function isRunFinished(run: RunStatus) {
  return run.status === "succeeded" || run.status === "failed";
}

/**
 * Syncs a run until it succeeds or fails and yields its status after each sync. A failure that can
 * pass, such as a timeout or a 503, is synced again after the poll interval.
 *
 * @param sync - Syncs the run once with the given request options.
 * @param options - The request options, which carry the signal that stops following, and the poll
 * interval.
 *
 * @throws A {@link CamsClientError} If a sync fails in a way that repeating it cannot fix.
 * @throws The reason of the signal, once it aborts.
 */
export async function* followRun(
  sync: (fetchOptions: Options) => Promise<RunStatus>,
  options: FollowRunOptions = {},
) {
  const { pollInterval = POLL_INTERVAL_MS, ...fetchOptions } = options;
  const { signal } = fetchOptions;

  // biome-ignore lint/suspicious/noUnnecessaryConditions: The loop ends with a return or a throw.
  while (true) {
    let run: RunStatus | undefined;
    try {
      // biome-ignore lint/performance/noAwaitInLoops: Each sync waits for the previous one.
      run = await sync(fetchOptions);
    } catch (error) {
      signal?.throwIfAborted();
      if (!(error instanceof CamsClientError && error.retryable)) {
        throw error;
      }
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

/** Reads the status of a run. */
function readRun(response: Response) {
  return readBody(RunStatusSchema, response);
}

/**
 * Syncs a run once and returns its status. A run that is no longer the open one is returned as CAMS
 * read it from the app. The request is not retried, because following the run is the retry.
 *
 * @param httpClient - The HTTP client to send the request with.
 * @param operationPath - The path of the lifecycle operation of the run.
 * @param runId - The run to sync.
 * @param fetchOptions - The request options.
 */
export async function syncRun(
  httpClient: CamsHttpClient,
  operationPath: string,
  runId: string,
  fetchOptions?: Options,
) {
  return await send(
    httpClient.post(`${runPath(operationPath, runId)}/sync`, {
      ...fetchOptions,
      retry: 0,
    }),
    readRun,
    readRunNotOpen,
  );
}

/**
 * Reads the status of a run without syncing it.
 *
 * @param httpClient - The HTTP client to send the request with.
 * @param operationPath - The path of the lifecycle operation of the run.
 * @param runId - The run to read.
 * @param fetchOptions - The request options.
 */
export async function getRun(
  httpClient: CamsHttpClient,
  operationPath: string,
  runId: string,
  fetchOptions?: Options,
) {
  return await send(
    httpClient.get(runPath(operationPath, runId), fetchOptions),
    readRun,
  );
}
