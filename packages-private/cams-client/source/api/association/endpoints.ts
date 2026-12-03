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

import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";

import { readRefusal } from "#lib/refusals";
import { readBody, send } from "#lib/response";

import {
  AssociationParamsSchema,
  AssociationPreviewSchema,
  AssociationRefusalSchema,
  AssociationSchema,
} from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type {
  AssociationOutcome,
  AssociationParams,
  AssociationPreview,
} from "./schema";

/**
 * Tells whether a workspace can be associated with the Commerce instance of the HTTP client,
 * without changing anything.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The project and the workspace to associate.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The app that the association would create, or the reason it cannot be created.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function previewAssociation(
  httpClient: CamsHttpClient,
  params: AssociationParams,
  fetchOptions?: Options,
): Promise<AssociationPreview> {
  const json = parseOrThrow(AssociationParamsSchema, params);
  return await send(
    httpClient.post("v1/extensions/association/preview", {
      ...fetchOptions,
      json,
    }),
    (response) => readBody(AssociationPreviewSchema, response),
  );
}

/**
 * Associates a workspace with the Commerce instance of the HTTP client.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The project and the workspace to associate.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The created extension and how the refresh of its scope tree ended, or why the workspace
 * cannot be associated: `duplicate-association` when it already is with this instance, or
 * `workspace-already-associated` when it is with another one.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function createAssociation(
  httpClient: CamsHttpClient,
  params: AssociationParams,
  fetchOptions?: Options,
): Promise<AssociationOutcome> {
  const json = parseOrThrow(AssociationParamsSchema, params);
  return await send(
    httpClient.post("v1/extensions/association", { ...fetchOptions, json }),
    async (response) => ({
      association: await readBody(AssociationSchema, response),
      kind: "associated" as const,
    }),
    (answer) => readRefusal(answer, AssociationRefusalSchema),
  );
}
