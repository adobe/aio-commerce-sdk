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

import { readRefusal } from "#lib/refusals";
import { readBody, send } from "#lib/response";
import { createRunEndpoints } from "#lib/runs";
import {
  ExtensionParamsSchema,
  PlanPreviewSchema,
  RunStatusSchema,
  StartParamsSchema,
} from "#lib/schema";

import {
  UninstallationPreviewRefusalSchema,
  UninstallationResultSchema,
  UninstallationRunSchema,
  UninstallationStartRefusalSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { ExtensionParams, StartParams } from "#lib/schema";
import type {
  UninstallationPreviewOutcome,
  UninstallationStartOutcome,
} from "./schema";

/**
 * Asks the app of an extension for an uninstallation plan, without changing anything.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to plan the uninstallation for.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/uninstallation/preview`,
      fetchOptions,
    ),
    async (response): Promise<UninstallationPreviewOutcome> =>
      response.status === HTTP_NO_CONTENT
        ? { kind: "no-plan" }
        : {
            kind: "planned",
            preview: await readBody(PlanPreviewSchema, response),
          },
    (answer) => readRefusal(answer, UninstallationPreviewRefusalSchema),
  );
}

/**
 * Starts the uninstallation with the plan, or without one when the preview returned `no-plan`. It
 * never unassociates the extension.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The new run, `uninstalled` with the extension when a start without a plan had nothing to
 * run, or why it did not start: for example `stale-plan` when the plan is no longer the pending
 * one, `nothing-to-uninstall` when the app needs a start without a plan, or `in-progress` with the
 * open run.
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/uninstallation`,
      {
        ...fetchOptions,
        json: planId === undefined ? undefined : { planId },
      },
    ),
    async (response): Promise<UninstallationStartOutcome> => {
      if (planId !== undefined) {
        return {
          kind: "started",
          run: await readBody(RunStatusSchema, response),
        };
      }

      if (response.status === HTTP_OK) {
        const { extension } = await readBody(
          UninstallationResultSchema,
          response,
        );
        return { extension, kind: "uninstalled" };
      }

      const { uninstallation } = await readBody(
        UninstallationRunSchema,
        response,
      );
      return { kind: "started", run: uninstallation };
    },
    (answer) => readRefusal(answer, UninstallationStartRefusalSchema),
  );
}

/** The run endpoints of the uninstallations. */
const uninstallationRuns = createRunEndpoints("uninstallation");
/**
 * Syncs an uninstallation run once: CAMS reads it from the app and records its outcome once it
 * ended. A run that is no longer the open one comes back as the app reports it, and nothing is
 * recorded. The request is not retried.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export const syncUninstallationRun = uninstallationRuns.syncRun;
/**
 * Syncs an uninstallation run until it succeeds or fails, and yields its status after each sync.
 * A retryable failure, such as a timeout or a 503, is synced again after the poll interval, until
 * too many syncs in a row failed. An aborted signal ends it with the signal's reason.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a sync fails with a failure that is not retryable, or too
 * many syncs in a row failed.
 */
export const followUninstallationRun = uninstallationRuns.followRun;
/**
 * Reads an uninstallation run without changing anything.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export const getUninstallationRun = uninstallationRuns.getRun;
