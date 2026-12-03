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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import ky, { HTTPError } from "ky";

import { RETRYABLE_STATUSES, readErrorAnswer } from "#lib/answer";
import { CAMS_REQUEST_TIMEOUT_MS, PROD_CAMS_URL } from "#lib/config";
import { CamsClientError } from "#lib/errors";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { KyInstance, KyRequest, Options } from "ky";

/** Defines the authentication of a CAMS request: the user token and the organization. */
export type CamsAuth = {
  /** Returns the IMS user token. It is called before every request. */
  getToken: () => Promise<string>;

  /** The IMS organization ID sent with every request. */
  orgId: string;
};

/** The Commerce instance a CAMS request acts on. */
export type CommerceInstance = {
  /** Commerce API base URL. */
  baseUrl: string;

  /** Deployment type of the Commerce instance. */
  env: CommerceEnv;
};

/** Defines the configuration required to build a CAMS HTTP client. */
export type CamsHttpClientConfig = {
  /**
   * The base URL to use for CAMS.
   *
   * @default "https://app-management.api.commerce.adobe.com"
   */
  baseUrl?: string;

  /** The Commerce instance headers to send with CAMS requests. */
  commerceInstance?: CommerceInstance;
};

/** Defines the parameters required to build an HTTP client for CAMS. */
export type CamsHttpClientParams = {
  /** The authentication of the requests. */
  auth: CamsAuth;

  /** The configuration for the CAMS HTTP client. */
  config?: CamsHttpClientConfig;

  /** Additional fetch options to use for the CAMS HTTP requests. */
  fetchOptions?: Options;
};

/**
 * Builds a before request hook that sets the user token as a bearer token, the IMS organization
 * id of the project and, when there is one, the Commerce instance.
 *
 * @param auth - The user token and the organization.
 * @param commerceInstance - The Commerce instance the requests act on, if any.
 *
 * @throws A {@link CamsClientError} If the token cannot be read.
 */
function buildAuthHook(auth: CamsAuth, commerceInstance?: CommerceInstance) {
  return async (request: KyRequest) => {
    let token: string;
    try {
      token = await auth.getToken();
    } catch (error) {
      throw new CamsClientError(stringifyError(error), { cause: error });
    }

    request.headers.set("Authorization", `Bearer ${token}`);
    request.headers.set("x-org-id", auth.orgId);

    if (commerceInstance) {
      request.headers.set("x-ac-url", commerceInstance.baseUrl);
      request.headers.set("x-ac-env", commerceInstance.env);
    }
  };
}

/**
 * Tells ky not to retry a failure that is not retryable: a token that cannot be read, or an answer
 * whose `retryable` flag is `false`. ky retries the other answers when their status is one of
 * {@link RETRYABLE_STATUSES}.
 *
 * @param state - The failure of the last attempt.
 */
async function shouldRetry({
  error,
}: {
  error: Error;
}): Promise<boolean | undefined> {
  if (error instanceof CamsClientError) {
    return error.retryable;
  }

  if (!(error instanceof HTTPError)) {
    return undefined;
  }

  // ky decides on a retry before the answer is read.
  const { body } = await readErrorAnswer(error.response);
  return body.retryable === false ? false : undefined;
}

/**
 * A Ky-based HTTP client used to make requests to CAMS.
 *
 * @see https://github.com/sindresorhus/ky
 */
export class CamsHttpClient {
  /** ky's `get` with the CAMS URL, auth and retries; an error status throws `HTTPError`. */
  public readonly get: KyInstance["get"];
  /** ky's `post` with the CAMS URL, auth and retries; an error status throws `HTTPError`. */
  public readonly post: KyInstance["post"];
  /** ky's `delete` with the CAMS URL, auth and retries; an error status throws `HTTPError`. */
  public readonly delete: KyInstance["delete"];
  /** ky's `patch` with the CAMS URL, auth and retries; an error status throws `HTTPError`. */
  public readonly patch: KyInstance["patch"];

  /**
   * Creates a new CAMS HTTP client instance.
   *
   * @param params - The authentication, configuration and fetch options.
   */
  public constructor(params: CamsHttpClientParams) {
    const { auth, config, fetchOptions } = params;
    const client = ky
      .create({
        hooks: {
          beforeRequest: [buildAuthHook(auth, config?.commerceInstance)],
        },
        prefixUrl: config?.baseUrl ?? PROD_CAMS_URL,
        retry: { shouldRetry, statusCodes: RETRYABLE_STATUSES },
        timeout: CAMS_REQUEST_TIMEOUT_MS,
      })
      .extend(fetchOptions ?? {});

    this.get = client.get.bind(client);
    this.post = client.post.bind(client);
    this.delete = client.delete.bind(client);
    this.patch = client.patch.bind(client);
  }
}
