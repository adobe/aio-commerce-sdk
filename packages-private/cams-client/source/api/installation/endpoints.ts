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
import { extensionPath } from "#lib/paths";
import { readRefusal } from "#lib/refusals";
import { parseBody, readBody, send } from "#lib/response";
import { createRunEndpoints } from "#lib/runs";
import {
  ExtensionParamsSchema,
  PlanPreviewSchema,
  RunStatusSchema,
  StartParamsSchema,
  ValidationSchema,
} from "#lib/schema";

import {
  InstallationPreviewRefusalSchema,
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
    async (response): Promise<InstallationPreviewOutcome> => {
      if (response.status === HTTP_NO_CONTENT) {
        return { kind: "no-plan" };
      }

      // A body with a plan that does not match the schema is an error, not a validation.
      const body = await readBody(v.looseObject({}), response);
      return "plan" in body
        ? { kind: "planned", preview: parseBody(PlanPreviewSchema, body) }
        : { kind: "validated", validation: parseBody(ValidationSchema, body) };
    },
    (answer) => readRefusal(answer, InstallationPreviewRefusalSchema),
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

const installationRuns = createRunEndpoints(installationPath);

/** Syncs an installation run once. */
export const syncInstallationRun = installationRuns.syncRun;

/** Follows an installation run until it succeeds or fails. */
export const followInstallationRun = installationRuns.followRun;

/** Reads an installation run without changing anything. */
export const getInstallationRun = installationRuns.getRun;
