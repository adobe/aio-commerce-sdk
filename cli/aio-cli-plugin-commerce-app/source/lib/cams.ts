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
import {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";

import { readCamsBaseUrl, readWorkspace } from "#lib/aio/config";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type {
  CamsInstanceApiClient,
  CommerceInstance,
} from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#lib/aio/config";

/** The name of CAMS in messages and in the `details.service` of the errors it caused. */
export const CAMS_NAME = "Commerce App Management Service";

/** What to do when the workspace needs an association. */
export const ASSOCIATE_HINT = "Run `aio commerce app associate`.";

/** The message of a command that needs an association the workspace doesn't have. */
export const NOT_ASSOCIATED_MESSAGE =
  "The workspace is not associated with a Commerce instance.";

/**
 * The association of the workspace with a Commerce instance, and the CAMS client for that instance.
 */
export type Association = {
  client: CamsInstanceApiClient;
  extensionId: string;
  instance: CommerceInstance;
  orgId: string;
};

/**
 * Creates the CAMS client for the extensions of the workspace's org on a Commerce instance.
 *
 * @param workspace - The workspace whose org the requests are made for.
 * @param commerceInstance - The Commerce instance the requests are about.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
export function createInstanceClient(
  workspace: Workspace,
  commerceInstance: CommerceInstance,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  return createCamsInstanceApiClient({
    auth: { getToken, orgId: workspace.orgId },
    config: { baseUrl: readCamsBaseUrl(), commerceInstance },
    fetchOptions: { hooks: createRequestHooks(diagnostics) },
  });
}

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
