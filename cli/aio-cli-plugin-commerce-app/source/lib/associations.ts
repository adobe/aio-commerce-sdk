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

import { CommandError, createRequestHooks } from "@adobe/aio-cli-lib-commerce";
import { createCamsWorkspaceApiClient } from "@aio-commerce-sdk/cams-client";

import { readCamsBaseUrl, readWorkspace } from "#lib/aio/config";
import { createInstanceClient } from "#lib/cams";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Workspace } from "#lib/aio/config";

/**
 * Creates the CAMS client for the selected workspace's extensions.
 *
 * @param workspace - The selected workspace.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
function createWorkspaceClient(
  workspace: Workspace,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  return createCamsWorkspaceApiClient({
    auth: { getToken, orgId: workspace.orgId },
    config: { baseUrl: readCamsBaseUrl() },
    fetchOptions: { hooks: createRequestHooks(diagnostics) },
  });
}

/**
 * Reads the association of the selected workspace from CAMS.
 *
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 *
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If the association names no Commerce instance.
 */
export async function readAssociation(
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  const workspace = readWorkspace();
  const extension = await createWorkspaceClient(
    workspace,
    getToken,
    diagnostics,
  ).getWorkspaceExtension({ workspaceId: workspace.workspaceId });

  if (!extension) {
    return null;
  }

  const { commerceBaseUrl, commerceEnv } = extension.scope;

  if (!commerceBaseUrl || commerceEnv === null) {
    throw new CommandError({
      code: "association-incomplete",
      hint: "Unassociate the app and associate it again.",
      message: `The association ${extension.id} names no Commerce instance.`,
    });
  }

  const associated = { baseUrl: commerceBaseUrl, env: commerceEnv };
  return {
    client: createInstanceClient(workspace, associated, getToken, diagnostics),
    extensionId: extension.id,
    instance: associated,
    orgId: workspace.orgId,
  };
}

/**
 * Reads the removed associations of the selected workspace that CAMS still keeps, each with the
 * client for the instance it named.
 *
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
export async function readRemovedAssociations(
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  const workspace = readWorkspace();
  const extensions = await createWorkspaceClient(
    workspace,
    getToken,
    diagnostics,
  ).listWorkspaceExtensions({ workspaceId: workspace.workspaceId });

  return extensions.flatMap(({ currentStatus, id, scope }) => {
    const { commerceBaseUrl, commerceEnv } = scope;

    if (
      currentStatus !== "UNASSOCIATED" ||
      commerceBaseUrl === null ||
      commerceBaseUrl === "" ||
      commerceEnv === null
    ) {
      return [];
    }

    const instance = { baseUrl: commerceBaseUrl, env: commerceEnv };
    return [
      {
        client: createInstanceClient(
          workspace,
          instance,
          getToken,
          diagnostics,
        ),
        extensionId: id,
        instance,
        orgId: workspace.orgId,
      },
    ];
  });
}
