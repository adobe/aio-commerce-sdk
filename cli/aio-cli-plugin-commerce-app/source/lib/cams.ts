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

import { createRequestHooks } from "@adobe/aio-cli-lib-commerce";
import { createCamsInstanceApiClient } from "@aio-commerce-sdk/cams-client";

import { readCamsBaseUrl } from "#lib/aio/config";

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
 * The association of a workspace with a Commerce instance, and the CAMS client for that instance.
 * `appArgs` are the flags that name the app in a command printed as a next step: empty in the app
 * project, `--workspace` outside one.
 */
export type Association = {
  appArgs: string[];
  client: CamsInstanceApiClient;
  extensionId: string;
  instance: CommerceInstance;
  orgId: string;
  workspaceId: string;
  workspaceName: string | undefined;
};

/**
 * Creates the CAMS client for the extensions of the workspace's org on a Commerce instance.
 *
 * @param workspace - The workspace, or only the org, the requests are made for.
 * @param commerceInstance - The Commerce instance the requests are about.
 * @param getToken - Reads the user's access token.
 * @param diagnostics - The command's diagnostics, which log each request.
 */
export function createInstanceClient(
  workspace: Pick<Workspace, "orgId">,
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
