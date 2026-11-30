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

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import { HTTPError, TimeoutError } from "ky";

import * as associationEndpoints from "#api/associations/endpoints";
import * as extensionEndpoints from "#api/extensions/endpoints";
import * as installationEndpoints from "#api/installations/endpoints";
import * as uninstallationEndpoints from "#api/uninstallations/endpoints";
import * as upgradeEndpoints from "#api/upgrades/endpoints";
import { getWorkspaceExtension } from "#api/workspaces/endpoints";
import { CAMS_REQUEST_TIMEOUT_MS } from "#lib/config";
import { CamsClientError, toCamsResponseError } from "#lib/errors";
import { CamsHttpClient } from "#lib/http-client";

import type {
  CamsHttpClientConfig,
  CamsHttpClientParams,
  CommerceInstance,
} from "#lib/http-client";

/** A function of the CAMS API that takes the HTTP client first and then its own arguments. */
export type CamsApiFunction<TArgs extends unknown[], TResult> = (
  httpClient: CamsHttpClient,
  ...args: TArgs
) => Promise<TResult>;

/** The functions of a CAMS API client, bound to its HTTP client. */
type CamsApiClientRecord<
  // biome-ignore lint/suspicious/noExplicitAny: We can't know the type of the argument/return type.
  TFunctions extends Record<string, CamsApiFunction<any[], any>>,
> = {
  [K in keyof TFunctions]: TFunctions[K] extends CamsApiFunction<
    infer TArgs,
    infer TResult
  >
    ? (...args: TArgs) => Promise<TResult>
    : never;
};

/** The parameters to build a CAMS API client for the workspace operations. */
export type CamsWorkspaceApiClientParams = Omit<
  CamsHttpClientParams,
  "config"
> & {
  config?: Omit<CamsHttpClientConfig, "commerceInstance">;
};

/** The parameters to build a CAMS API client for the operations on a Commerce instance. */
export type CamsInstanceApiClientParams = Omit<
  CamsHttpClientParams,
  "config"
> & {
  config: CamsHttpClientConfig & { commerceInstance: CommerceInstance };
};

/** Turns a failure of a call into a {@link CamsClientError}. Validation errors pass through. */
async function toCamsError(error: unknown) {
  if (
    error instanceof CamsClientError ||
    error instanceof CommerceSdkValidationError
  ) {
    return error;
  }

  if (error instanceof HTTPError) {
    return await toCamsResponseError(error);
  }

  if (error instanceof TimeoutError) {
    return new CamsClientError(
      `The Commerce App Management Service did not answer within ${CAMS_REQUEST_TIMEOUT_MS / 1000} seconds`,
      { cause: error, retryable: true },
    );
  }

  return new CamsClientError(
    "The Commerce App Management Service could not be reached",
    { cause: error, retryable: true },
  );
}

/** Binds the functions to the HTTP client and reports their failures as {@link CamsClientError}. */
function bind<
  // biome-ignore lint/suspicious/noExplicitAny: We can't know the type of the argument/return type.
  TFunctions extends Record<string, CamsApiFunction<any[], any>>,
>(httpClient: CamsHttpClient, functions: TFunctions) {
  return Object.fromEntries(
    Object.entries(functions).map(([key, fn]) => [
      key,
      async (...args: unknown[]) => {
        try {
          return await fn(httpClient, ...args);
        } catch (error) {
          throw await toCamsError(error);
        }
      },
    ]),
  ) as CamsApiClientRecord<TFunctions>;
}

/**
 * Creates a CAMS API client for the workspace operations, which send no Commerce instance headers.
 * @param params - The parameters to build the HTTP client that will communicate with CAMS.
 */
export function createCamsWorkspaceApiClient(
  params: CamsWorkspaceApiClientParams,
) {
  return bind(new CamsHttpClient(params), { getWorkspaceExtension });
}

/**
 * A CAMS API client for the workspace operations.
 * @see {@link createCamsWorkspaceApiClient}
 */
export type CamsWorkspaceApiClient = ReturnType<
  typeof createCamsWorkspaceApiClient
>;

/**
 * Creates a customized CAMS API client for the workspace operations.
 * @param params - The parameters to build the HTTP client that will communicate with CAMS.
 * @param functions - The API functions to include in the client.
 */
export function createCustomCamsWorkspaceApiClient<
  // biome-ignore lint/suspicious/noExplicitAny: We can't know the type of the argument/return type.
  TFunctions extends Record<string, CamsApiFunction<any[], any>>,
>(params: CamsWorkspaceApiClientParams, functions: TFunctions) {
  return bind(new CamsHttpClient(params), functions);
}

/**
 * Creates a CAMS API client for the operations on the extensions of a Commerce instance, which send
 * the Commerce instance headers.
 * @param params - The parameters to build the HTTP client that will communicate with CAMS.
 */
export function createCamsInstanceApiClient(
  params: CamsInstanceApiClientParams,
) {
  return bind(new CamsHttpClient(params), {
    ...extensionEndpoints,
    ...associationEndpoints,
    ...installationEndpoints,
    ...uninstallationEndpoints,
    ...upgradeEndpoints,
  });
}

/**
 * A CAMS API client for the operations on the extensions of a Commerce instance.
 * @see {@link createCamsInstanceApiClient}
 */
export type CamsInstanceApiClient = ReturnType<
  typeof createCamsInstanceApiClient
>;

/**
 * Creates a customized CAMS API client for the operations on the extensions of a Commerce instance.
 * @param params - The parameters to build the HTTP client that will communicate with CAMS.
 * @param functions - The API functions to include in the client.
 */
export function createCustomCamsInstanceApiClient<
  // biome-ignore lint/suspicious/noExplicitAny: We can't know the type of the argument/return type.
  TFunctions extends Record<string, CamsApiFunction<any[], any>>,
>(params: CamsInstanceApiClientParams, functions: TFunctions) {
  return bind(new CamsHttpClient(params), functions);
}
