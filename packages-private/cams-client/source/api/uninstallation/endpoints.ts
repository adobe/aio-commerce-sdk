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

import {
  HTTP_NO_CONTENT,
  HTTP_OK,
} from "@adobe/aio-commerce-lib-core/responses";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";

import {
  readPlanned,
  readRefusal,
  readStarted,
  UNINSTALLATION_PREVIEW_REFUSALS,
  UNINSTALLATION_START_REFUSALS,
} from "#lib/outcomes";
import { extensionPath } from "#lib/paths";
import { readBody, send } from "#lib/response";
import { followRun, getRun, syncRun } from "#lib/runs";
import {
  ExtensionParamsSchema,
  RunParamsSchema,
  StartParamsSchema,
} from "#lib/schema";

import { UninstallationResultSchema, UninstallationRunSchema } from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { FollowRunOptions } from "#lib/runs";
import type {
  ExtensionParams,
  RunParams,
  RunStatus,
  StartParams,
} from "#lib/schema";
import type {
  UninstallationPreviewOutcome,
  UninstallationStartOutcome,
} from "./types";

/** The path of the uninstallation of an extension, relative to the base URL. */
function uninstallationPath(extensionId: string) {
  return `${extensionPath(extensionId)}/uninstallation`;
}

/**
 * Reads the answer to an uninstallation started without a plan: the uninstalled extension when there
 * was nothing to run, or the run.
 */
async function readStartWithoutPlan(
  response: Response,
): Promise<UninstallationStartOutcome> {
  if (response.status === HTTP_OK) {
    const { extension } = await readBody(UninstallationResultSchema, response);

    return { extension, kind: "uninstalled" };
  }

  const { uninstallation } = await readBody(UninstallationRunSchema, response);

  return { kind: "started", run: uninstallation };
}

/**
 * Asks the app of an extension for an uninstallation plan, without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to plan the uninstallation for.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The plan with its validation, `no-plan` when the uninstallation needs none, or why there
 * is no plan: for example `plan-blocked` with the blocking issues.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function previewUninstallation(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<UninstallationPreviewOutcome> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.post(`${uninstallationPath(extensionId)}/preview`, fetchOptions),
    async (response): Promise<UninstallationPreviewOutcome> =>
      response.status === HTTP_NO_CONTENT
        ? { kind: "no-plan" }
        : await readPlanned(response),
    (answer) => readRefusal(answer, UNINSTALLATION_PREVIEW_REFUSALS),
  );
}

/**
 * Starts the uninstallation with the plan, or without one when the preview returned `no-plan`. It
 * never unassociates the extension.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The new run, `uninstalled` with the extension when a start without a plan had nothing to
 * run, or why it did not start: for example `stale-plan` when the plan is no longer the pending one,
 * `nothing-to-uninstall` when the app needs a start without a plan, or `in-progress` with the open
 * run.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function startUninstallation(
  httpClient: CamsHttpClient,
  params: StartParams,
  fetchOptions?: Options,
): Promise<UninstallationStartOutcome> {
  const { extensionId, planId } = parseOrThrow(StartParamsSchema, params);

  return await send(
    httpClient.post(uninstallationPath(extensionId), {
      ...fetchOptions,
      ...(planId !== undefined && { json: { planId } }),
    }),
    planId === undefined ? readStartWithoutPlan : readStarted,
    (answer) => readRefusal(answer, UNINSTALLATION_START_REFUSALS),
  );
}

/**
 * Syncs an uninstallation run once: CAMS reads it from the app and records its outcome once it ended.
 * A run that is no longer the open one is returned as the app reports it, and nothing is recorded.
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
export async function syncUninstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
): Promise<RunStatus> {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await syncRun(
    httpClient,
    uninstallationPath(extensionId),
    runId,
    fetchOptions,
  );
}

/**
 * Follows an uninstallation run: syncs it until it succeeds or fails and yields its status after each
 * sync. Failures that can pass, such as a timeout or a 503, are synced again.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the requests.
 * @param params - The extension and the run to follow.
 * @param options - The {@link FollowRunOptions}: the request options, whose `signal` stops following,
 * and the poll interval.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a sync fails in a way that repeating it cannot fix.
 * @throws The reason of the signal, once it aborts.
 */
export function followUninstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  options?: FollowRunOptions,
): AsyncGenerator<RunStatus, void> {
  return followRun(
    async (fetchOptions) =>
      await syncUninstallationRun(httpClient, params, fetchOptions),
    options,
  );
}

/**
 * Reads an uninstallation run without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the run to read.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getUninstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
): Promise<RunStatus> {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await getRun(
    httpClient,
    uninstallationPath(extensionId),
    runId,
    fetchOptions,
  );
}
