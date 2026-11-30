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
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";

import {
  followUninstallationRun,
  previewUninstallation,
  startUninstallation,
} from "#api/uninstallation/endpoints";
import {
  readRefusal,
  UNASSOCIATION_REFUSALS,
  UPDATE_REFUSALS,
} from "#lib/outcomes";
import { extensionPath } from "#lib/paths";
import { readBody, send } from "#lib/response";
import { ExtensionParamsSchema } from "#lib/schema";

import {
  ExtensionListSchema,
  ExtensionSchema,
  ScopeSyncSchema,
  UnassociationSchema,
  UpdateExtensionParamsSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { FollowRunOptions } from "#lib/runs";
import type { ExtensionParams, RunStatus } from "#lib/schema";
import type { UpdateExtensionParams } from "./schema";
import type {
  Extension,
  ExtensionDeletionOutcome,
  ExtensionUpdateOutcome,
  ScopeSync,
  UnassociationOutcome,
} from "./types";

/**
 * Lists the extensions on the Commerce instance of the HTTP client.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getAllExtensions(
  httpClient: CamsHttpClient,
  fetchOptions?: Options,
): Promise<Extension[]> {
  return await send(httpClient.get("v1/extensions", fetchOptions), (response) =>
    readBody(ExtensionListSchema, response),
  );
}

/**
 * Gets an extension by its id.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to get.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getExtensionById(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<Extension> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.get(extensionPath(extensionId), fetchOptions),
    (response) => readBody(ExtensionSchema, response),
  );
}

/**
 * Updates the given fields of an extension.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension, the fields to change and, optionally, the version to change.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The updated extension, or `stale-config` when the version to change is not the current one.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function updateExtension(
  httpClient: CamsHttpClient,
  params: UpdateExtensionParams,
  fetchOptions?: Options,
): Promise<ExtensionUpdateOutcome> {
  const { extensionId, ifMatch, ...fields } = parseOrThrow(
    UpdateExtensionParamsSchema,
    params,
  );

  const headers = new Headers(
    fetchOptions?.headers as ConstructorParameters<typeof Headers>[0],
  );
  if (ifMatch !== undefined) {
    headers.set("If-Match", ifMatch);
  }

  return await send(
    httpClient.patch(extensionPath(extensionId), {
      ...fetchOptions,
      headers,
      json: fields,
    }),
    async (response) => ({
      extension: await readBody(ExtensionSchema, response),
      kind: "updated" as const,
    }),
    (answer) => readRefusal(answer, UPDATE_REFUSALS),
  );
}

/**
 * Unassociates an extension that is not installed. It never uninstalls the app.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to unassociate.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The unassociated extension with the cleanup result, `already-unassociated`, or why it was
 * not unassociated: `uninstall-required` while the app is installed, or `in-progress` while a run is
 * open.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails, for example with `app-cleanup-failed`.
 */
export async function deleteExtension(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<ExtensionDeletionOutcome> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.delete(extensionPath(extensionId), fetchOptions),
    async (response) =>
      response.status === HTTP_NO_CONTENT
        ? { kind: "already-unassociated" as const }
        : {
            kind: "unassociated" as const,
            unassociation: await readBody(UnassociationSchema, response),
          },
    (answer) => readRefusal(answer, UNASSOCIATION_REFUSALS),
  );
}

/**
 * Uninstalls the app of an extension with a plan when it needs one, follows that run, and then
 * unassociates the extension. The plan starts without review, so its non-blocking issues are
 * accepted.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the requests.
 * @param params - The extension to unassociate.
 * @param options - The {@link FollowRunOptions}: the request options, whose `signal` stops the
 * flow, and the poll interval of the uninstallation run.
 *
 * @returns The unassociated extension with the uninstallation run, `already-unassociated`,
 * `uninstall-failed` with the failed run, or the refusal of the step that stopped the flow.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If a request fails.
 * @throws The reason of the signal, once it aborts.
 */
export async function unassociateExtension(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  options: FollowRunOptions = {},
): Promise<UnassociationOutcome> {
  const { pollInterval: _, ...fetchOptions } = options;
  let run: RunStatus | null = null;

  const preview = await previewUninstallation(httpClient, params, fetchOptions);
  if (preview.kind === "planned") {
    const started = await startUninstallation(
      httpClient,
      { ...params, planId: preview.preview.plan.id },
      fetchOptions,
    );

    if (started.kind === "started") {
      const runParams = { ...params, runId: started.run.id };
      for await (const synced of followUninstallationRun(
        httpClient,
        runParams,
        options,
      )) {
        run = synced;
      }

      if (run?.status === "failed") {
        return { kind: "uninstall-failed", run };
      }
    } else if (started.kind !== "not-installed") {
      return started;
    }
  } else if (preview.kind !== "no-plan" && preview.kind !== "not-associated") {
    return preview;
  }

  const deletion = await deleteExtension(httpClient, params, fetchOptions);
  return deletion.kind === "unassociated" ? { ...deletion, run } : deletion;
}

/**
 * Asks the app of an extension to refresh its scope tree from the Commerce instance.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to refresh the scopes of.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The outcome of the refresh and the scope tree.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function syncExtensionScopes(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
): Promise<ScopeSync> {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await send(
    httpClient.post(`${extensionPath(extensionId)}/scopes/sync`, fetchOptions),
    (response) => readBody(ScopeSyncSchema, response),
  );
}
