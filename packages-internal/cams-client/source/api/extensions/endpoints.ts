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
import { ExtensionParamsSchema } from "#lib/schema";

import {
  ExtensionListSchema,
  ExtensionSchema,
  ScopeSyncSchema,
  UnassociationRefusalSchema,
  UnassociationSchema,
  UpdateExtensionParamsSchema,
  UpdateRefusalSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { ExtensionParams } from "#lib/schema";
import type {
  Extension,
  ExtensionDeletionOutcome,
  ExtensionUpdateOutcome,
  ScopeSync,
  UpdateExtensionParams,
} from "./schema";

/**
 * Lists the extensions on the Commerce instance of the HTTP client.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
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
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to get.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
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
    httpClient.get(
      `v1/extensions/${encodeURIComponent(extensionId)}`,
      fetchOptions,
    ),
    (response) => readBody(ExtensionSchema, response),
  );
}

/**
 * Updates the given fields of an extension.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension, the fields to change and, optionally, the version to change.
 * @param fetchOptions - The ky options of this request only, such as a `signal`, with `headers` in
 * a form that `Headers` takes.
 *
 * @returns The updated extension, or `stale-config` when the version to change is not the current
 * one.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function updateExtension(
  httpClient: CamsHttpClient,
  params: UpdateExtensionParams,
  fetchOptions?: Omit<Options, "headers"> & {
    headers?: ConstructorParameters<typeof Headers>[0];
  },
): Promise<ExtensionUpdateOutcome> {
  const { extensionId, ifMatch, ...fields } = parseOrThrow(
    UpdateExtensionParamsSchema,
    params,
  );

  const headers = new Headers(fetchOptions?.headers);

  if (ifMatch !== undefined) {
    headers.set("If-Match", ifMatch);
  }

  return await send(
    httpClient.patch(`v1/extensions/${encodeURIComponent(extensionId)}`, {
      ...fetchOptions,
      headers,
      json: fields,
    }),
    async (response) => ({
      extension: await readBody(ExtensionSchema, response),
      kind: "updated" as const,
    }),
    (answer) => readRefusal(answer, UpdateRefusalSchema),
  );
}

/**
 * Unassociates an extension that is not installed. It never uninstalls the app.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to unassociate.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The unassociated extension with the cleanup result, `already-unassociated`, or why it
 * was not unassociated: `uninstall-required` while the app is installed, or `in-progress` while a
 * run is open.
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
    httpClient.delete(
      `v1/extensions/${encodeURIComponent(extensionId)}`,
      fetchOptions,
    ),
    async (response) =>
      response.status === HTTP_NO_CONTENT
        ? { kind: "already-unassociated" as const }
        : {
            kind: "unassociated" as const,
            unassociation: await readBody(UnassociationSchema, response),
          },
    (answer) => readRefusal(answer, UnassociationRefusalSchema),
  );
}

/**
 * Asks the app of an extension to refresh its scope tree from the Commerce instance.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The extension to refresh the scopes of.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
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
    httpClient.post(
      `v1/extensions/${encodeURIComponent(extensionId)}/scopes/sync`,
      fetchOptions,
    ),
    (response) => readBody(ScopeSyncSchema, response),
  );
}
