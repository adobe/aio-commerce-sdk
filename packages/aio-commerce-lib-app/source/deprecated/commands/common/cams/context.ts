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

import aioIms from "@adobe/aio-lib-ims";
import {
  CamsClientError,
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";
import {
  getAioCliEnv,
  getAioProjectContext,
} from "@aio-commerce-sdk/scripting-utils/aio";

import { resolveCamsBaseUrl } from "#deprecated/commands/common/cams/config";

import type {
  CamsInstanceApiClient,
  CamsWorkspaceApiClient,
  WorkspaceExtension,
} from "@aio-commerce-sdk/cams-client";
import type { Options } from "ky";
import type { AssociatedCommerceData } from "#management/association/types";

/** What a command needs to talk to CAMS about the current workspace. */
export type CamsContext = {
  createWorkspaceClient: () => CamsWorkspaceApiClient;
  createInstanceClient: (
    commerceInstance: AssociatedCommerceData,
  ) => CamsInstanceApiClient;
  baseUrl: string;
  project: ReturnType<typeof getAioProjectContext>["project"];
};

/** Gets an IMS access token for the current CLI IMS context. */
export async function getUserToken(): Promise<string> {
  const contextName = (await aioIms.context.getCurrent()) ?? "cli";
  return aioIms.getToken(contextName, {});
}

/**
 * Reads the current App Builder project and supplies lazy CAMS client factories.
 * @param getToken - Reads the user token before every request. Defaults to the AIO CLI token.
 */
export function createCamsContext(
  getToken: () => Promise<string> = getUserToken,
): CamsContext {
  const { project } = getAioProjectContext();
  const baseUrl = resolveCamsBaseUrl(getAioCliEnv());
  const params = {
    auth: { getToken, orgId: project.org.ims_org_id },
    config: { baseUrl },
  };

  return {
    baseUrl,
    createInstanceClient: (commerceInstance) =>
      createCamsInstanceApiClient({
        ...params,
        config: { ...params.config, commerceInstance },
      }),
    createWorkspaceClient: () => createCamsWorkspaceApiClient(params),
    project,
  };
}

/** Finds the extension associated with the current workspace without changing the context. */
export async function findWorkspaceExtension(
  context: CamsContext,
  fetchOptions?: Options,
) {
  return await context
    .createWorkspaceClient()
    .getWorkspaceExtension(
      { workspaceId: context.project.workspace.id },
      fetchOptions,
    );
}

/**
 * Reads the Commerce instance from an extension's explicit scope fields.
 * @throws A {@link CamsClientError} If the extension or its Commerce instance is missing.
 */
export function requireCommerceInstance(
  extension: WorkspaceExtension | null,
): AssociatedCommerceData {
  if (!extension) {
    throw new CamsClientError(
      "This workspace is not associated with an app extension.",
    );
  }

  const { scope } = extension;
  if (!(scope?.commerceBaseUrl && scope.commerceEnv)) {
    throw new CamsClientError(
      `The extension "${extension.id}" has no Commerce instance configuration.`,
    );
  }

  return { baseUrl: scope.commerceBaseUrl, env: scope.commerceEnv };
}
