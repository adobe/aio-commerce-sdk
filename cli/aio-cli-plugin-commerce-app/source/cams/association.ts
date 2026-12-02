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
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";

import { createTokenReader } from "#aio/auth";
import { readCamsBaseUrl, readWorkspace } from "#aio/config";
import { instanceMismatch } from "#aio/instance";
import { CommandError } from "#base/error";

import type {
  CamsInstanceApiClient,
  CommerceInstance,
} from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#aio/config";

/** What to do when the workspace needs an association. */
export const ASSOCIATE_HINT = "Run `aio commerce app associate`.";

export const NOT_ASSOCIATED_MESSAGE =
  "The workspace is not associated with a Commerce instance.";

/** The association of the workspace with a Commerce instance, and the CAMS client for that instance. */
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
  getToken = createTokenReader(),
) {
  return createCamsInstanceApiClient({
    auth: { getToken, orgId: workspace.orgId },
    config: { baseUrl: readCamsBaseUrl(), commerceInstance },
  });
}

/**
 * Reads the association of the workspace from CAMS.
 *
 * @param workspace - The workspace to read the association of.
 * @param getToken - Reads the user's access token.
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If the association names no Commerce instance.
 */
export async function findAssociation(
  workspace: Workspace,
  getToken = createTokenReader(),
) {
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

  const instance = { baseUrl: commerceBaseUrl, env: commerceEnv };
  return {
    client: createInstanceClient(workspace, instance, getToken),
    extensionId: extension.id,
    instance,
    orgId: workspace.orgId,
  };
}

/**
 * Reads the association of the selected workspace, which a command acts on, and checks that
 * `--instance`, when given, names its instance.
 *
 * @param flags - The command's flags, with `--instance` when given.
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If `--instance` names another instance.
 */
export async function resolveAssociation(flags: { instance?: URL }) {
  const association = await findAssociation(readWorkspace());
  const mismatch =
    association && instanceMismatch(association.instance, flags.instance);

  if (mismatch) {
    throw mismatch;
  }

  return association;
}

/**
 * Reads the association of the selected workspace, as {@link resolveAssociation} does, for a
 * command that needs one.
 *
 * @param flags - The command's flags, with `--instance` when given.
 * @throws A {@link CommandError} If the workspace is not associated.
 */
export async function requireAssociation(flags: { instance?: URL }) {
  const association = await resolveAssociation(flags);

  if (!association) {
    throw new CommandError({
      code: "not-associated",
      hint: ASSOCIATE_HINT,
      message: NOT_ASSOCIATED_MESSAGE,
    });
  }

  return association;
}
