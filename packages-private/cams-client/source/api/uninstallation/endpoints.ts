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

import { extensionPath } from "#lib/paths";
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

/** The path of the uninstallation of an extension, relative to the base URL. */
function uninstallationPath(extensionId: string) {
  return `${extensionPath(extensionId)}/uninstallation`;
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

const uninstallationRuns = createRunEndpoints(uninstallationPath);

/** Syncs an uninstallation run once. */
export const syncUninstallationRun = uninstallationRuns.syncRun;

/** Follows an uninstallation run until it succeeds or fails. */
export const followUninstallationRun = uninstallationRuns.followRun;

/** Reads an uninstallation run without changing anything. */
export const getUninstallationRun = uninstallationRuns.getRun;
