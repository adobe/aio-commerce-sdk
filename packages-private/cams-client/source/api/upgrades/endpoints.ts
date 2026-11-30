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
import { HTTPError } from "ky";

import { readAnswer } from "#lib/errors";
import { extensionPath } from "#lib/paths";
import { readAndParseBody, readAndParseOptionalBody } from "#lib/response";
import {
  ExtensionParamsSchema,
  RunParamsSchema,
  StartParamsSchema,
} from "#lib/schema";

import { AttemptStatusSchema, UpgradePlanAnswerSchema } from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsHttpClient } from "#lib/http-client";
import type { ExtensionParams, RunParams, StartParams } from "#lib/schema";

/** The path of the upgrades of an extension, relative to the base URL. */
function upgradesPath(extensionId: string) {
  return `${extensionPath(extensionId)}/upgrades`;
}

/**
 * Asks CAMS to plan an upgrade of the extension.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to plan the upgrade for.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function previewUpgrade(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);
  const { plan } = await readAndParseBody(
    UpgradePlanAnswerSchema,
    httpClient.post(`${upgradesPath(extensionId)}/preview`, fetchOptions),
  );

  return plan;
}

/**
 * Starts the planned upgrade.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The status of the new attempt.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function startUpgrade(
  httpClient: CamsHttpClient,
  params: StartParams,
  fetchOptions?: Options,
) {
  const { extensionId, planId } = parseOrThrow(StartParamsSchema, params);

  return await readAndParseBody(
    AttemptStatusSchema,
    httpClient.post(upgradesPath(extensionId), {
      ...fetchOptions,
      json: { planId },
    }),
  );
}

/**
 * Syncs an upgrade attempt once. When CAMS answers that the attempt is not the open one, reads it
 * without syncing instead.
 *
 * The requests are not retried, because the polling loop is the retry.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the attempt to sync.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function syncUpgradeRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
) {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  try {
    return await readAndParseBody(
      AttemptStatusSchema,
      httpClient.post(
        `${upgradesPath(extensionId)}/${encodeURIComponent(runId)}/sync`,
        { ...fetchOptions, retry: 0 },
      ),
    );
  } catch (error) {
    if (
      error instanceof HTTPError &&
      error.response.status === HTTP_CONFLICT &&
      (await readAnswer(error.response)).code === "attempt-not-open"
    ) {
      return await getUpgradeRun(httpClient, params, {
        ...fetchOptions,
        retry: 0,
      });
    }

    throw error;
  }
}

/**
 * Reads an upgrade attempt without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the attempt to read.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getUpgradeRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
) {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await readAndParseBody(
    AttemptStatusSchema,
    httpClient.get(
      `${upgradesPath(extensionId)}/${encodeURIComponent(runId)}`,
      fetchOptions,
    ),
  );
}

/**
 * Reads the latest upgrade attempt without changing anything. Attempts that ran another operation
 * do not count.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to read the latest attempt of.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The attempt, or `null` when there is none.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getLatestUpgradeRun(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await readAndParseOptionalBody(
    AttemptStatusSchema,
    httpClient.get(upgradesPath(extensionId), fetchOptions),
  );
}
