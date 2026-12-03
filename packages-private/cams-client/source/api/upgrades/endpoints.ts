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

import { readRefusal } from "#lib/refusals";
import { readBody, send } from "#lib/response";
import { createRunEndpoints } from "#lib/runs";
import {
  ExtensionParamsSchema,
  PlannedStartParamsSchema,
  PlanPreviewSchema,
  RunStatusSchema,
} from "#lib/schema";

import {
  UpgradePreviewRefusalSchema,
  UpgradeStartRefusalSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type {
  ExtensionParams,
  PlannedStartParams,
  RunStatus,
} from "#lib/schema";
import type { UpgradePreviewOutcome, UpgradeStartOutcome } from "./schema";

/**
 * Asks the app of an extension for an upgrade plan. CAMS records that an upgrade is available.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to plan the upgrade for.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/upgrades/preview`,
      fetchOptions,
    ),
    async (response) => ({
      kind: "planned" as const,
      preview: await readBody(PlanPreviewSchema, response),
    }),
    (answer) => readRefusal(answer, UpgradePreviewRefusalSchema),
  );
}

/**
 * Starts the planned upgrade.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension and the plan to start.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The new run, or why it did not start: for example `stale-plan` when the plan is no
 * longer the pending one, or `in-progress` with the open run.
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/upgrades`,
      {
        ...fetchOptions,
        json: { planId },
      },
    ),
    async (response) => ({
      kind: "started" as const,
      run: await readBody(RunStatusSchema, response),
    }),
    (answer) => readRefusal(answer, UpgradeStartRefusalSchema),
  );
}

/** The run endpoints of the upgrades. */
const upgradeRuns = createRunEndpoints("upgrades");
/**
 * Syncs an upgrade run once: CAMS reads it from the app and records its outcome once it ended. A
 * run that is no longer the open one comes back as the app reports it, and nothing is recorded. The
 * request is not retried.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export const syncUpgradeRun = upgradeRuns.syncRun;
/**
 * Syncs an upgrade run until it succeeds or fails, and yields its status after each sync. A
 * retryable failure, such as a timeout or a 503, is synced again after the poll interval, until too
 * many syncs in a row failed.
 *
 * @example
 * ```ts
 * for await (const run of client.followUpgradeRun({ extensionId, runId })) {
 *   console.log(run.status);
 * }
 * ```
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a sync fails with a failure that is not retryable, or too
 * many syncs in a row failed.
 * @throws The reason of the signal once it aborts.
 */
export const followUpgradeRun = upgradeRuns.followRun;
/**
 * Reads an upgrade run without changing anything.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export const getUpgradeRun = upgradeRuns.getRun;

/**
 * Reads the latest upgrade run without changing anything. Runs of another operation do not count.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to read the latest run of.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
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
    httpClient.get(
      `v1/extensions/${encodeURIComponent(extensionId)}/upgrades`,
      fetchOptions,
    ),
    async (response) =>
      response.status === HTTP_NO_CONTENT
        ? null
        : await readBody(RunStatusSchema, response),
  );
}
