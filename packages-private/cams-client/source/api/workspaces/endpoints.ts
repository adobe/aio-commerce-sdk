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

import { workspacePath } from "#lib/paths";
import { readBody, send } from "#lib/response";

import { WorkspaceExtensionListSchema, WorkspaceParamsSchema } from "./schema";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Options } from "ky";
import type { CamsClientError } from "#lib/errors";
import type { CamsHttpClient } from "#lib/http-client";
import type { WorkspaceParams } from "./schema";
import type { WorkspaceExtension } from "./types";

/**
 * Gets the extension associated with a workspace. CAMS also lists the workspace's unassociated
 * extensions for a while, which this skips.
 *
 * @param httpClient - The {@link CamsHttpClient} to use to make the request.
 * @param params - The workspace to look the extension up by.
 * @param fetchOptions - The {@link Options} to use to make the request.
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
  const { workspaceId } = parseOrThrow(WorkspaceParamsSchema, params);

  const extensions = await send(
    httpClient.config.commerceInstance?.env,
    httpClient.get(`${workspacePath(workspaceId)}/extensions`, fetchOptions),
    async (response) => await readBody(WorkspaceExtensionListSchema, response),
  );

  return (
    extensions.find(
      (extension) => extension.currentStatus !== "UNASSOCIATED",
    ) ?? null
  );
}
