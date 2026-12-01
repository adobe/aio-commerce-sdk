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
  getImsAuthProvider,
  resolveImsAuthParams,
} from "@adobe/aio-commerce-lib-auth";
import { buildErrorResponse } from "@adobe/aio-commerce-lib-core/responses";

import type { RuntimeActionParams } from "@adobe/aio-commerce-lib-core/params";
import type { AppDbConnectionOptions } from "@aio-commerce-sdk/common-utils/storage";

const HTTP_NOT_FOUND = 404;
const HTTP_BAD_GATEWAY = 502;
const HTTP_SERVICE_UNAVAILABLE = 503;

/** Thrown when the action cannot reach the App Builder Database. */
export class AppDbUnavailableError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppDbUnavailableError";
  }
}

/**
 * Resolves how to reach the App Builder Database of the app from the action params.
 * The database environment follows `AIO_CLI_ENV` and the region follows `AIO_DB_REGION`,
 * which the generator copies from `app.config.yaml`.
 * @param params - The action params, carrying the IMS credentials.
 */
export async function resolveAppDbConnection(
  params: RuntimeActionParams,
): Promise<AppDbConnectionOptions> {
  const env = params.AIO_CLI_ENV;
  if (env === "stage" || env === "prod") {
    process.env.AIO_DB_ENVIRONMENT = env;
  }

  let token: string;
  try {
    token = await getImsAuthProvider(
      resolveImsAuthParams(params),
    ).getAccessToken();
  } catch (error) {
    throw new AppDbUnavailableError(
      "The app has no IMS credentials to access the database",
      { cause: error },
    );
  }

  const region = params.AIO_DB_REGION;
  return {
    namespace: process.env.__OW_NAMESPACE,
    region: typeof region === "string" && region ? region : undefined,
    token,
  };
}

/**
 * Maps an App Builder Database failure to an error response, or returns null when unknown.
 * @param error - The error thrown while reaching the database.
 */
export function toAppDbErrorResponse(error: unknown) {
  if (error instanceof AppDbUnavailableError) {
    return buildErrorResponse(HTTP_SERVICE_UNAVAILABLE, {
      body: { code: "db-unavailable", message: error.message },
    });
  }

  if (!(error instanceof Error) || error.name !== "DbError") {
    return null;
  }

  const status = (error as { httpStatusCode?: number }).httpStatusCode;
  if (status === HTTP_NOT_FOUND) {
    return buildErrorResponse(HTTP_NOT_FOUND, {
      body: {
        code: "db-not-provisioned",
        message: "The app has no database provisioned",
      },
    });
  }

  if (status === 401 || status === 403) {
    return buildErrorResponse(HTTP_SERVICE_UNAVAILABLE, {
      body: {
        code: "db-unavailable",
        message: "The app credentials cannot access the database",
      },
    });
  }

  return buildErrorResponse(HTTP_BAD_GATEWAY, {
    body: { code: "db-error", message: error.message },
  });
}
