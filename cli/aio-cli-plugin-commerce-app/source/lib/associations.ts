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

import { readCamsBaseUrl } from "#lib/aio/config";
import { createInstanceClient } from "#lib/cams";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type {
  CommerceInstance,
  Extension,
} from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#lib/aio/config";
import type { Association } from "#lib/cams";

/** A workspace as CAMS looks its extensions up: its id and its organization. */
type WorkspaceRef = Pick<Workspace, "orgId" | "workspaceId">;

/**
 * Creates the CAMS client for a workspace's extensions.
 *
 * @param workspace - The workspace.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
function createWorkspaceClient(
  workspace: WorkspaceRef,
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
 * The instance an extension names, or `null` when it names none.
 *
 * @param extension - The extension.
 */
function findInstance({ scope }: Pick<Extension, "scope">) {
  const { commerceBaseUrl, commerceEnv } = scope;
  return commerceBaseUrl === null ||
    commerceBaseUrl === "" ||
    commerceEnv === null
    ? null
    : ({
        baseUrl: commerceBaseUrl,
        env: commerceEnv,
      } satisfies CommerceInstance);
}

/**
 * The association an extension records, with the client for its instance. Its `appArgs` are empty.
 *
 * @param extension - The extension.
 * @param instance - The instance the extension names.
 * @param orgId - The organization the requests are made for.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
function toAssociation(
  { id, scope }: Pick<Extension, "id" | "scope">,
  instance: CommerceInstance,
  orgId: string,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  return {
    appArgs: [],
    client: createInstanceClient({ orgId }, instance, getToken, diagnostics),
    extensionId: id,
    instance,
    orgId,
    workspaceId: scope.workspaceId,
    workspaceName: scope.workspaceName,
  } satisfies Association;
}

/**
 * The association an extension records, for a command that acts on it.
 *
 * @throws A {@link CommandError} If the extension names no Commerce instance.
 */
function requireAssociation(
  extension: Pick<Extension, "id" | "scope">,
  orgId: string,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  const instance = findInstance(extension);

  if (!instance) {
    throw new CommandError({
      code: "association-incomplete",
      hint: "Unassociate the app and associate it again.",
      message: `The association ${extension.id} names no Commerce instance.`,
    });
  }

  return toAssociation(extension, instance, orgId, getToken, diagnostics);
}

/**
 * Reads the association of a workspace from CAMS.
 *
 * @param workspace - The workspace and its organization.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 *
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If the association names no Commerce instance.
 */
export async function readAssociation(
  workspace: WorkspaceRef,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  const extension = await createWorkspaceClient(
    workspace,
    getToken,
    diagnostics,
  ).getWorkspaceExtension({ workspaceId: workspace.workspaceId });

  return extension
    ? requireAssociation(extension, workspace.orgId, getToken, diagnostics)
    : null;
}

/**
 * Reads an association from CAMS by its extension id. The extension routes need its instance.
 *
 * @param extensionId - The CAMS extension of the association.
 * @param orgId - The organization the request is made for.
 * @param instance - The instance the extension is associated with.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 *
 * @throws A {@link CommandError} If the association names no Commerce instance.
 * @throws A CAMS client error with a 404 If the extension doesn't exist.
 */
export async function readAssociationById(
  extensionId: string,
  orgId: string,
  instance: CommerceInstance,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  const extension = await createInstanceClient(
    { orgId },
    instance,
    getToken,
    diagnostics,
  ).getExtensionById({ extensionId });

  return requireAssociation(extension, orgId, getToken, diagnostics);
}

/**
 * Reads the removed associations of a workspace that CAMS still keeps, each with the client for the
 * instance it named.
 *
 * @param workspace - The workspace and its organization.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
export async function readRemovedAssociations(
  workspace: WorkspaceRef,
  getToken: () => Promise<string>,
  diagnostics: Diagnostics,
) {
  const extensions = await createWorkspaceClient(
    workspace,
    getToken,
    diagnostics,
  ).listWorkspaceExtensions({ workspaceId: workspace.workspaceId });

  return extensions.flatMap((extension) => {
    const instance = findInstance(extension);
    return extension.currentStatus === "UNASSOCIATED" && instance
      ? [
          toAssociation(
            extension,
            instance,
            workspace.orgId,
            getToken,
            diagnostics,
          ),
        ]
      : [];
  });
}
