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
import * as v from "valibot";

import { ExtensionSchema } from "#api/extensions/schema";
import {
  INSTALLATION_PREVIEW_REFUSALS,
  INSTALLATION_START_REFUSALS,
  readRefusal,
  readStarted,
} from "#lib/outcomes";
import { extensionPath } from "#lib/paths";
import { parseBody, readBody, send } from "#lib/response";
import { followRun, getRun, syncRun } from "#lib/runs";
import {
  ExtensionParamsSchema,
  PlanPreviewSchema,
  RunParamsSchema,
  StartParamsSchema,
  ValidationSchema,
} from "#lib/schema";

import { InstallationRunSchema } from "./schema";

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
  InstallationPreviewOutcome,
  InstallationStartOutcome,
} from "./types";

/** The path of the installation of an extension, relative to the base URL. */
function installationPath(extensionId: string) {
  return `${extensionPath(extensionId)}/installation`;
}

/**
 * Reads the answer to an installation preview. An app without lifecycle plans answers with its
 * validation, or with nothing when it has no validation either.
 */
async function readPreview(
  response: Response,
): Promise<InstallationPreviewOutcome> {
  if (response.status === HTTP_NO_CONTENT) {
    return { kind: "no-plan" };
  }

  // A body with a plan that does not match the schema is an error, not a validation.
  const body = await readBody(v.looseObject({}), response);

  return "plan" in body
    ? { kind: "planned", preview: parseBody(PlanPreviewSchema, body) }
    : { kind: "validated", validation: parseBody(ValidationSchema, body) };
}

/**
 * Reads the answer to an installation started without a plan: the installed extension when there
 * was nothing to run, or the run.
 */
async function readStartWithoutPlan(
  response: Response,
): Promise<InstallationStartOutcome> {
  if (response.status === HTTP_OK) {
    return {
      extension: await readBody(ExtensionSchema, response),
      kind: "installed",
    };
  }

  const { installation } = await readBody(InstallationRunSchema, response);

  return { kind: "started", run: installation };
}

/**
 * Asks the app of an extension for an installation plan, without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to plan the installation for.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The plan with its validation, or why there is none: `validated` with the validation of
 * an app without lifecycle plans, `no-plan` when the app validates nothing either, or a refusal, for
 * example `plan-blocked` with the blocking issues or `not-installable` when the app is already
 * installed.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function previewInstallation(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<InstallationPreviewOutcome> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.post(`${installationPath(extensionId)}/preview`, fetchOptions),
    readPreview,
    (answer) => readRefusal(answer, INSTALLATION_PREVIEW_REFUSALS),
  );
}

/**
 * Starts the installation with the plan, or without one for an app without lifecycle plans.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The new run, `installed` with the extension when a start without a plan had nothing to
 * run, or why it did not start: for example `stale-plan` when the plan is no longer the pending one,
 * or `in-progress` with the open run.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function startInstallation(
  httpClient: CamsHttpClient,
  params: StartParams,
  fetchOptions?: Options,
): Promise<InstallationStartOutcome> {
  const { extensionId, planId } = parseOrThrow(StartParamsSchema, params);

  return await send(
    httpClient.post(installationPath(extensionId), {
      ...fetchOptions,
      ...(planId !== undefined && { json: { planId } }),
    }),
    planId === undefined ? readStartWithoutPlan : readStarted,
    (answer) => readRefusal(answer, INSTALLATION_START_REFUSALS),
  );
}

/**
 * Syncs an installation run once: CAMS reads it from the app and records its outcome once it ended.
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
export async function syncInstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
): Promise<RunStatus> {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await syncRun(
    httpClient,
    installationPath(extensionId),
    runId,
    fetchOptions,
  );
}

/**
 * Follows an installation run: syncs it until it succeeds or fails and yields its status after each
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
export function followInstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  options?: FollowRunOptions,
): AsyncGenerator<RunStatus, void> {
  return followRun(
    async (fetchOptions) =>
      await syncInstallationRun(httpClient, params, fetchOptions),
    options,
  );
}

/**
 * Reads an installation run without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the run to read.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getInstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
): Promise<RunStatus> {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await getRun(
    httpClient,
    installationPath(extensionId),
    runId,
    fetchOptions,
  );
}
