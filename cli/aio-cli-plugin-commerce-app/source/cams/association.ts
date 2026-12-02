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

import { readWorkspace } from "#aio/config";
import { instanceMismatch } from "#aio/instance";
import { CommandError } from "#base/error";
import { createCamsClients } from "#cams/client";

import type {
  CamsInstanceApiClient,
  CommerceInstance,
} from "@aio-commerce-sdk/cams-client";
import type { createTokenReader } from "#aio/auth";
import type { Workspace } from "#aio/config";

/** What to do when the workspace needs an association. */
export const ASSOCIATE_HINT = "Run `aio commerce app associate`.";

/** The error of a command that needs an association the workspace doesn't have. */
export const NOT_ASSOCIATED = {
  code: "not-associated",
  hint: ASSOCIATE_HINT,
  message: "The workspace is not associated with a Commerce instance.",
} as const;

/** The association of the workspace with a Commerce instance, and a CAMS client for that instance. */
export type Association = {
  client: CamsInstanceApiClient;
  extensionId: string;
  instance: CommerceInstance;
};

/**
 * Reads the association of the workspace from CAMS.
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If the association names no Commerce instance.
 */
export async function findAssociation(
  workspace: Workspace,
  getToken?: ReturnType<typeof createTokenReader>,
) {
  const clients = createCamsClients(workspace, getToken);

  const extension = await clients.workspace.getWorkspaceExtension({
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
    client: clients.forInstance(instance),
    extensionId: extension.id,
    instance,
  } satisfies Association;
}

/**
 * Reads the association of the selected workspace, which a command acts on, and checks that
 * `--instance`, when given, names its instance.
 *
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
 * @throws A {@link CommandError} If the workspace is not associated.
 */
export async function requireAssociation(flags: { instance?: URL }) {
  const association = await resolveAssociation(flags);

  if (!association) {
    throw new CommandError(NOT_ASSOCIATED);
  }

  return association;
}
