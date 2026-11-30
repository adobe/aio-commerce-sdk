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

import { HTTP_ACCEPTED } from "@adobe/aio-commerce-lib-core/responses";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";

import { ExtensionSchema } from "#api/extensions/schema";
import { extensionPath } from "#lib/paths";
import { readAndParseBody, readAndParseOptionalBody } from "#lib/response";
import {
  ExtensionParamsSchema,
  RunParamsSchema,
  RunStatusSchema,
  StartParamsSchema,
} from "#lib/schema";

import { InstallationPreviewSchema, InstallationStartedSchema } from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { HTTPError, Options } from "ky";
import type { CamsHttpClient } from "#lib/http-client";
import type { ExtensionParams, RunParams, StartParams } from "#lib/schema";

/** The path of the installation of an extension, relative to the base URL. */
function installationPath(extensionId: string) {
  return `${extensionPath(extensionId)}/installation`;
}

/**
 * Asks the app of an extension for an installation plan, without changing anything.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to plan the installation for.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The plan with its validation, only the validation for an app without plans, or `null`
 * for an app that has neither.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function previewInstallation(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await readAndParseOptionalBody(
    InstallationPreviewSchema,
    httpClient.post(`${installationPath(extensionId)}/preview`, fetchOptions),
  );
}

/**
 * Starts the planned installation.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The status of the new run.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function startInstallation(
  httpClient: CamsHttpClient,
  params: StartParams,
  fetchOptions?: Options,
) {
  const { extensionId, planId } = parseOrThrow(StartParamsSchema, params);

  return await readAndParseBody(
    RunStatusSchema,
    httpClient.post(installationPath(extensionId), {
      ...fetchOptions,
      json: { planId },
    }),
  );
}

/**
 * Installs an app that has no installation plan.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to install.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The run to sync when the installation runs, or the installed extension when it finished
 * without a run.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function startInstallationWithoutPlan(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);
  const response = await httpClient.post(
    installationPath(extensionId),
    fetchOptions,
  );

  if (response.status === HTTP_ACCEPTED) {
    return await readAndParseBody(InstallationStartedSchema, response);
  }

  return await readAndParseBody(ExtensionSchema, response);
}

/**
 * Syncs the open installation run and records its outcome once it ended.
 *
 * The request is not retried, because the polling loop is the retry.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension and the run to sync.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function syncInstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
) {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await readAndParseBody(
    RunStatusSchema,
    httpClient.post(
      `${installationPath(extensionId)}/${encodeURIComponent(runId)}/sync`,
      { ...fetchOptions, retry: 0 },
    ),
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
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getInstallationRun(
  httpClient: CamsHttpClient,
  params: RunParams,
  fetchOptions?: Options,
) {
  const { extensionId, runId } = parseOrThrow(RunParamsSchema, params);

  return await readAndParseBody(
    RunStatusSchema,
    httpClient.get(
      `${installationPath(extensionId)}/${encodeURIComponent(runId)}`,
      fetchOptions,
    ),
  );
}
