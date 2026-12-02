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

import { HTTP_NO_CONTENT } from "@adobe/aio-commerce-lib-core/responses";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";

import {
  readPlanned,
  readRefusal,
  readStarted,
  UPGRADE_PREVIEW_REFUSALS,
  UPGRADE_START_REFUSALS,
} from "#lib/outcomes";
import { extensionPath } from "#lib/paths";
import { readBody, send } from "#lib/response";
import { followRun, getRun, syncRun } from "#lib/runs";
import {
  ExtensionParamsSchema,
  PlannedStartParamsSchema,
  RunParamsSchema,
  RunStatusSchema,
} from "#lib/schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { FollowRunOptions } from "#lib/runs";
import type {
  ExtensionParams,
  PlannedStartParams,
  RunParams,
  RunStatus,
} from "#lib/schema";
import type { UpgradePreviewOutcome, UpgradeStartOutcome } from "./types";

/** The path of the upgrades of an extension, relative to the base URL. */
function upgradesPath(extensionId: string) {
  return `${extensionPath(extensionId)}/upgrades`;
}

/**
 * Asks the app of an extension for an upgrade plan. CAMS records that an upgrade is available.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to plan the upgrade for.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The plan with its validation, or why there is none: for example `already-current` when
 * the app is up to date, or `upgrade-conflict` while an upgrade runs.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function previewUpgrade(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<UpgradePreviewOutcome> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.post(`${upgradesPath(extensionId)}/preview`, fetchOptions),
    readPlanned,
    (answer) => readRefusal(answer, UPGRADE_PREVIEW_REFUSALS),
  );
}

/**
 * Starts the planned upgrade.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The new run, or why it did not start: for example `stale-plan` when the plan is no longer
 * the pending one, or `in-progress` with the open run.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function startUpgrade(
  httpClient: CamsHttpClient,
  params: PlannedStartParams,
  fetchOptions?: Options,
): Promise<UpgradeStartOutcome> {
  const { extensionId, planId } = parseOrThrow(
    PlannedStartParamsSchema,
    params,
  );

  return await send(
    httpClient.post(upgradesPath(extensionId), {
      ...fetchOptions,
      json: { planId },
    }),
    readStarted,
    (answer) => readRefusal(answer, UPGRADE_START_REFUSALS),
  );
}

/**
 * Syncs an upgrade run once: CAMS reads it from the app and records its outcome once it ended. A run
 * that is no longer the open one is returned as the app reports it, and nothing is recorded.
 *
 * The request is not retried, because following the run is the retry.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the run to sync.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails, for example with `attempt-not-found`.
 */
export async function syncUpgradeRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
): Promise<RunStatus> {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await syncRun(
    httpClient,
    upgradesPath(extensionId),
    runId,
    fetchOptions,
  );
}

/**
 * Follows an upgrade run: syncs it until it succeeds or fails and yields its status after each sync.
 * Failures that can pass, such as a timeout or a 503, are synced again.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the requests.
 * @param params - The extension and the run to follow.
 * @param options - The {@link FollowRunOptions}: the request options, whose `signal` stops following,
 * and the poll interval.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a sync fails in a way that repeating it cannot fix.
 * @throws The reason of the signal, once it aborts.
 *
 * @example
 * ```ts
 * for await (const run of client.followUpgradeRun({ extensionId, runId })) {
 *   console.log(run.status);
 * }
 * ```
 */
export function followUpgradeRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  options?: FollowRunOptions,
): AsyncGenerator<RunStatus, void> {
  return followRun(
    async (fetchOptions) =>
      await syncUpgradeRun(httpClient, params, fetchOptions),
    options,
  );
}

/**
 * Reads an upgrade run without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the run to read.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getUpgradeRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
): Promise<RunStatus> {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await getRun(
    httpClient,
    upgradesPath(extensionId),
    runId,
    fetchOptions,
  );
}

/**
 * Reads the latest upgrade run without changing anything. Runs of another operation do not count.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to read the latest run of.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The run, or `null` when there is none.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getLatestUpgradeRun(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<RunStatus | null> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.get(upgradesPath(extensionId), fetchOptions),
    async (response) =>
      response.status === HTTP_NO_CONTENT
        ? null
        : await readBody(RunStatusSchema, response),
  );
}
