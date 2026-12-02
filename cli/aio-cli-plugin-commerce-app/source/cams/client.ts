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

import { COMMERCE_ENVS } from "@adobe/aio-commerce-lib-core/commerce";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import {
  CamsClientError,
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";

import { createTokenReader, LOGIN_HINT } from "#aio/auth";
import { readCamsBaseUrl } from "#aio/config";
import { CommandError, ExitCode } from "#base/error";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#aio/config";

/** How to give the credential access to a Commerce instance of each deployment type. */
const COMMERCE_ACCESS_HINTS: Record<
  CommerceEnv,
  { label: string; hint: string }
> = {
  paas: {
    hint: "Create the credential's technical account as an admin user in the Commerce instance, with the permissions the app needs.",
    label: "PaaS",
  },
  saas: {
    hint: "Add the Adobe Commerce as a Cloud Service API to the credential and assign it a profile for the Commerce instance.",
    label: "SaaS",
  },
};

const CAMS_HINTS = new Map([
  [
    "commerce-access-denied",
    COMMERCE_ENVS.map((env) => {
      const { hint, label } = COMMERCE_ACCESS_HINTS[env];
      return `On ${label}: ${hint}`;
    }).join(" "),
  ],
  ["invalid-token", LOGIN_HINT],
  [
    "project-access-denied",
    "Add the I/O Management API to the workspace credential.",
  ],
]);

/**
 * The error of a failed call to CAMS. CAMS codes pass through, and a missing resource exits with 3.
 * A {@link CommandError} that made the call fail, such as a failed login, is thrown as it is.
 */
function fromCamsError(error: unknown) {
  if (!(error instanceof CamsClientError)) {
    return error;
  }

  if (error.cause instanceof CommandError) {
    return error.cause;
  }

  const env = COMMERCE_ENVS.find((known) => known === error.commerceEnv);

  const hint =
    (error.code === "commerce-access-denied" && env
      ? COMMERCE_ACCESS_HINTS[env].hint
      : undefined) ??
    (error.code === undefined ? undefined : CAMS_HINTS.get(error.code)) ??
    (error.retryable ? "Try again in a moment." : undefined);

  return new CommandError(
    {
      code:
        error.code === undefined
          ? "cams-request-failed"
          : { passthrough: error.code },
      exitCode:
        error.status === HTTP_NOT_FOUND ? ExitCode.NotFound : ExitCode.Failed,
      hint,
      message: error.message,
    },
    { cause: error },
  );
}

/** Yields the runs that `runs` yields, and throws a failure of CAMS as a {@link CommandError}. */
async function* rethrowFromRuns<T>(runs: AsyncGenerator<T, void>) {
  try {
    yield* runs;
  } catch (error) {
    throw fromCamsError(error);
  }
}

/**
 * The client with each call throwing a failure of CAMS as a {@link CommandError}, which the base
 * command reports with CAMS's code.
 */
function throwCommandErrors<T extends object>(client: T) {
  return new Proxy<T>(client, {
    get: (target: object, key) => {
      const call = Reflect.get(target, key);

      if (typeof call !== "function") {
        return call;
      }

      return (...args: unknown[]) => {
        const result = call(...args);

        return result instanceof Promise
          ? result.catch((error: unknown) => {
              throw fromCamsError(error);
            })
          : rethrowFromRuns(result);
      };
    },
  });
}

/**
 * Creates the CAMS clients for the workspace. They share one token reader, and their calls throw
 * a {@link CommandError} when CAMS fails.
 */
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
      throwCommandErrors(
        createCamsInstanceApiClient({
          ...params,
          config: { ...params.config, commerceInstance },
        }),
      ),
    workspace: throwCommandErrors(createCamsWorkspaceApiClient(params)),
  };
}
