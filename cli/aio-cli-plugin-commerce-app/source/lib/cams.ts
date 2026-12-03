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

import { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";

import { readCamsBaseUrl, readWorkspace } from "#lib/aio/config";
import { assertSameInstance } from "#lib/aio/instance";

import type {
  CamsInstanceApiClient,
  CommerceInstance,
} from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#lib/aio/config";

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
 */
export function createInstanceClient(
  workspace: Workspace,
  commerceInstance: CommerceInstance,
  getToken: () => Promise<string>,
) {
  return createCamsInstanceApiClient({
    auth: { getToken, orgId: workspace.orgId },
    config: { baseUrl: readCamsBaseUrl(), commerceInstance },
  });
}

/**
 * Reads the association of the selected workspace from CAMS, and checks that `--instance`, when
 * given, names its instance.
 *
 * @param getToken - Reads the user's access token.
 * @param instance - The instance that `--instance` names, when given.
 *
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If the association names no Commerce instance, or `--instance`
 * names another one.
 */
export async function readAssociation(
  getToken: () => Promise<string>,
  instance?: URL,
) {
  const workspace = readWorkspace();
  const workspaceClient = createCamsWorkspaceApiClient({
    auth: { getToken, orgId: workspace.orgId },
    config: { baseUrl: readCamsBaseUrl() },
  });

  const extension = await workspaceClient.getWorkspaceExtension({
    workspaceId: workspace.workspaceId,
  });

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
  assertSameInstance(associated, instance);
  return {
    client: createInstanceClient(workspace, associated, getToken),
    extensionId: extension.id,
    instance: associated,
    orgId: workspace.orgId,
  };
}
