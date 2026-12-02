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
import { readCamsBaseUrl } from "#aio/config";
import { CommandError } from "#base/error";

import type {
  CamsInstanceApiClient,
  CommerceInstance,
} from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#aio/config";

/** The hint of an error that associating the workspace fixes. */
export const ASSOCIATE_FIRST_HINT = "Run `aio commerce app associate` first.";

/** The remediation of a check that associating the workspace fixes. */
export const ASSOCIATE_REMEDIATION = "Run `aio commerce app associate`.";

/** The association of the workspace with a Commerce instance, and a CAMS client for that instance. */
export type Association = {
  client: CamsInstanceApiClient;
  extensionId: string;
  instance: CommerceInstance;
};

/** Creates the CAMS clients for the workspace. They share one token reader. */
export function createCamsClients(
  workspace: Workspace,
  getToken = createTokenReader(),
) {
  const params = {
    auth: { getToken, orgId: workspace.orgId },
    config: { baseUrl: readCamsBaseUrl() },
  };

  return {
    forInstance: (commerceInstance: CommerceInstance) =>
      createCamsInstanceApiClient({
        ...params,
        config: { ...params.config, commerceInstance },
      }),
    workspace: createCamsWorkspaceApiClient(params),
  };
}

const TRAILING_SLASHES = /\/+$/u;

/** Normalizes a base URL as the URL standard does, without a trailing slash. */
export function normalizeBaseUrl(url: string) {
  return (URL.canParse(url) ? new URL(url).href : url).replace(
    TRAILING_SLASHES,
    "",
  );
}

/** Whether two base URLs name the same instance, ignoring a trailing slash and the case of the host. */
export function isSameInstance(left: string, right: string) {
  return normalizeBaseUrl(left) === normalizeBaseUrl(right);
}

/**
 * Reads the association of the workspace from CAMS.
 * @returns The association, or `null` when the workspace is not associated.
 * @throws A {@link CommandError} If the association names no Commerce instance.
 */
export async function findAssociation(
  workspace: Workspace,
  getToken?: () => Promise<string>,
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
 * Checks that `--instance`, when given, is the instance of the association.
 * @throws A {@link CommandError} If it names another instance.
 */
export function assertAssociatedInstance(
  association: Association,
  instanceFlag: string | undefined,
) {
  if (
    instanceFlag &&
    !isSameInstance(instanceFlag, association.instance.baseUrl)
  ) {
    throw new CommandError({
      code: "instance-mismatch",
      hint: "Leave out --instance to use the associated instance, or unassociate the app and associate it with the other one.",
      message: `The workspace is associated with ${association.instance.baseUrl}, not ${instanceFlag}.`,
    });
  }
}

/**
 * Reads the association of the workspace, which lifecycle commands act on.
 * @throws A {@link CommandError} If the workspace is not associated, or `--instance` names another instance.
 */
export async function requireAssociation(
  workspace: Workspace,
  instanceFlag: string | undefined,
) {
  const association = await findAssociation(workspace);

  if (!association) {
    throw new CommandError({
      code: "not-associated",
      hint: ASSOCIATE_FIRST_HINT,
      message: "The workspace is not associated with a Commerce instance.",
    });
  }

  assertAssociatedInstance(association, instanceFlag);

  return association;
}
