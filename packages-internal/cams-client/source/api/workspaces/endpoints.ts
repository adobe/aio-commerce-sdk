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

import { readBody, send } from "#lib/response";

import { WorkspaceExtensionListSchema, WorkspaceParamsSchema } from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { WorkspaceExtension, WorkspaceParams } from "./schema";

/**
 * Lists the extensions of a workspace: the one associated with it, and the unassociated ones that
 * CAMS keeps for a while.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The workspace whose extensions to list.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function listWorkspaceExtensions(
  httpClient: CamsHttpClient,
  params: WorkspaceParams,
  fetchOptions?: Options,
): Promise<WorkspaceExtension[]> {
  const { workspaceId } = parseOrThrow(WorkspaceParamsSchema, params);
  return await send(
    httpClient.get(
      `v1/workspaces/${encodeURIComponent(workspaceId)}/extensions`,
      fetchOptions,
    ),
    (response) => readBody(WorkspaceExtensionListSchema, response),
  );
}

/**
 * Gets the extension associated with a workspace, skipping the unassociated ones that
 * {@link listWorkspaceExtensions} also returns.
 *
 * @param httpClient - The client the request goes through, with the user's token and organization.
 * @param params - The workspace to look the extension up by.
 * @param fetchOptions - The ky options of this request only, such as a `signal`.
 *
 * @returns The extension, or `null` when the workspace is not associated.
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws A {@link CamsClientError} If the request fails.
 */
export async function getWorkspaceExtension(
  httpClient: CamsHttpClient,
  params: WorkspaceParams,
  fetchOptions?: Options,
): Promise<WorkspaceExtension | null> {
  const extensions = await listWorkspaceExtensions(
    httpClient,
    params,
    fetchOptions,
  );

  return (
    extensions.find(
      (extension) => extension.currentStatus !== "UNASSOCIATED",
    ) ?? null
  );
}
