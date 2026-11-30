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

import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";

import { extensionPath } from "#lib/paths";
import { readAndParseBody, readAndParseOptionalBody } from "#lib/response";
import { ExtensionParamsSchema } from "#lib/schema";

import {
  ExtensionListSchema,
  ExtensionSchema,
  ScopeSyncSchema,
  UnassociationSchema,
  UpdateExtensionParamsSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { HTTPError, Options } from "ky";
import type { CamsHttpClient } from "#lib/http-client";
import type { ExtensionParams } from "#lib/schema";
import type { UpdateExtensionParams } from "./schema";

/**
 * Lists the extensions on the Commerce instance of the HTTP client.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getAllExtensions(
  httpClient: CamsHttpClient,
  fetchOptions?: Options,
) {
  return await readAndParseBody(
    ExtensionListSchema,
    httpClient.get("v1/extensions", fetchOptions),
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
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getExtensionById(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await readAndParseBody(
    ExtensionSchema,
    httpClient.get(extensionPath(extensionId), fetchOptions),
  );
}

/**
 * Updates the given fields of an extension.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension, the fields to change and, optionally, the version to change.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The updated extension.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function updateExtension(
  httpClient: CamsHttpClient,
  params: UpdateExtensionParams,
  fetchOptions?: Options,
) {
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

  return await readAndParseBody(
    ExtensionSchema,
    httpClient.patch(extensionPath(extensionId), {
      ...fetchOptions,
      headers,
      json: fields,
    }),
  );
}

/**
 * Unassociates an extension that is not installed. It never uninstalls the app.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The extension to unassociate.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @returns The unassociated extension and the cleanup result, or `null` when it was already unassociated.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function deleteExtension(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await readAndParseOptionalBody(
    UnassociationSchema,
    httpClient.delete(extensionPath(extensionId), fetchOptions),
  );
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
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function syncExtensionScopes(
  httpClient: CamsHttpClient,
  params: ExtensionParams,
  fetchOptions?: Options,
) {
  const { extensionId } = parseOrThrow(ExtensionParamsSchema, params);

  return await readAndParseBody(
    ScopeSyncSchema,
    httpClient.post(`${extensionPath(extensionId)}/scopes/sync`, fetchOptions),
  );
}
