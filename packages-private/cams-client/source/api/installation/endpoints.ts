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
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";

import { ExtensionSchema } from "#api/extensions/schema";
import { readRefusal } from "#lib/refusals";
import { readBody, send } from "#lib/response";
import { createRunEndpoints } from "#lib/runs";
import {
  ExtensionParamsSchema,
  RunStatusSchema,
  StartParamsSchema,
} from "#lib/schema";

import {
  InstallationPreviewRefusalSchema,
  InstallationPreviewSchema,
  InstallationRunSchema,
  InstallationStartRefusalSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { ExtensionParams, StartParams } from "#lib/schema";
import type {
  InstallationPreviewOutcome,
  InstallationStartOutcome,
} from "./schema";

/**
 * Asks the app of an extension for an installation plan, without changing anything.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to plan the installation for.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The plan with its validation, or why there is none: `validated` with the validation of
 * an app without lifecycle plans, `no-plan` when the app validates nothing either, or a refusal,
 * for example `plan-blocked` with the blocking issues or `not-installable` when the app is already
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/installation/preview`,
      fetchOptions,
    ),
    async (response): Promise<InstallationPreviewOutcome> => {
      if (response.status === HTTP_NO_CONTENT) {
        return { kind: "no-plan" };
      }

      const { plan, ...validation } = await readBody(
        InstallationPreviewSchema,
        response,
      );
      return plan === undefined
        ? { kind: "validated", validation }
        : { kind: "planned", preview: { ...validation, plan } };
    },
    (answer) => readRefusal(answer, InstallationPreviewRefusalSchema),
  );
}

/**
 * Starts the installation with the plan, or without one for an app without lifecycle plans.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The new run, `installed` with the extension when a start without a plan had nothing to
 * run, or why it did not start: for example `stale-plan` when the plan is no longer the pending
 * one, or `in-progress` with the open run.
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/installation`,
      {
        ...fetchOptions,
        json: planId === undefined ? undefined : { planId },
      },
    ),
    async (response): Promise<InstallationStartOutcome> => {
      if (planId !== undefined) {
        return {
          kind: "started",
          run: await readBody(RunStatusSchema, response),
        };
      }

      if (response.status === HTTP_OK) {
        return {
          extension: await readBody(ExtensionSchema, response),
          kind: "installed",
        };
      }

      const { installation } = await readBody(InstallationRunSchema, response);
      return { kind: "started", run: installation };
    },
    (answer) => readRefusal(answer, InstallationStartRefusalSchema),
  );
}

/** The run endpoints of the installations. */
const installationRuns = createRunEndpoints("installation");
/**
 * Syncs an installation run once: CAMS reads it from the app and records its outcome once it ended.
 * A run that is no longer the open one comes back as the app reports it, and nothing is recorded.
 * The request is not retried.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export const syncInstallationRun = installationRuns.syncRun;
/**
 * Syncs an installation run until it succeeds or fails, and yields its status after each sync. A
 * retryable failure, such as a timeout or a 503, is synced again after the poll interval, until too
 * many syncs in a row failed. An aborted signal ends it with the signal's reason.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a sync fails with a failure that is not retryable, or too
 * many syncs in a row failed.
 */
export const followInstallationRun = installationRuns.followRun;
/**
 * Reads an installation run without changing anything.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export const getInstallationRun = installationRuns.getRun;
