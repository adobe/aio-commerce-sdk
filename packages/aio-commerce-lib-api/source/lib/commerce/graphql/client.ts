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

import { createKy, optionallyExtendKy } from "#utils/http/ky";

import { buildAuthBeforeRequestHook } from "../helpers";
import { CommerceGraphQLError } from "./error";

import type { BeforeRequestHook, KyInstance } from "ky";
import type { JsonObject, JsonValue } from "type-fest";
import type { CommerceGraphQLErrorCode } from "./error";
import type {
  CommerceGraphQLConfig,
  CommerceGraphQLResult,
  GraphQLRequest,
  GraphQLResponseError,
} from "./types";

/** The codes of Commerce's GraphQL error categories, from the `category` extension of an error. */
const CATEGORY_CODES: Partial<Record<string, CommerceGraphQLErrorCode>> = {
  "graphql-already-exists": "ALREADY_EXISTS",
  "graphql-authentication": "UNAUTHENTICATED",
  "graphql-authorization": "UNAUTHORIZED",
  "graphql-input": "INVALID_INPUT",
  "graphql-no-such-entity": "NOT_FOUND",
};

/** The codes of the `code` extension, which the GraphQL services of a SaaS instance send. */
const EXTENSION_CODES: Partial<Record<string, CommerceGraphQLErrorCode>> = {
  BAD_USER_INPUT: "INVALID_INPUT",
  FORBIDDEN: "UNAUTHORIZED",
  GRAPHQL_PARSE_FAILED: "INVALID_INPUT",
  GRAPHQL_VALIDATION_FAILED: "INVALID_INPUT",
  NOT_FOUND: "NOT_FOUND",
  UNAUTHENTICATED: "UNAUTHENTICATED",
};

/** The codes of the `classification` extension, which SaaS services built on graphql-java send. */
const CLASSIFICATION_CODES: Partial<Record<string, CommerceGraphQLErrorCode>> =
  {
    BAD_REQUEST: "INVALID_INPUT",
    InvalidSyntax: "INVALID_INPUT",
    NOT_FOUND: "NOT_FOUND",
    PERMISSION_DENIED: "UNAUTHORIZED",
    UNAUTHENTICATED: "UNAUTHENTICATED",
    ValidationError: "INVALID_INPUT",
  };

/**
 * Reads the code of a GraphQL error from its `category` extension, which PaaS sends, else its
 * `code`, else its `classification`, which SaaS services send.
 *
 * @param error - The first error of the response.
 * @returns The code of the first of these extensions with a known value, or `UNKNOWN`.
 */
function readErrorCode(error: GraphQLResponseError) {
  const fields = [
    [error.extensions?.category, CATEGORY_CODES],
    [error.extensions?.code, EXTENSION_CODES],
    [error.extensions?.classification, CLASSIFICATION_CODES],
  ] as const;

  for (const [value, codes] of fields) {
    const code = typeof value === "string" ? codes[value] : undefined;

    if (code !== undefined) {
      return code;
    }
  }

  return "UNKNOWN";
}

/**
 * Gets the URL of the GraphQL API a configuration names: `graphql` under the base URL, or
 * `admin/graphql` for the Admin GraphQL API of a SaaS instance.
 * @param config - The client's configuration.
 */
function getGraphQLUrl(config: CommerceGraphQLConfig) {
  const url = new URL(
    config.baseUrl.endsWith("/") ? config.baseUrl : `${config.baseUrl}/`,
  );

  url.pathname += config.endpoint === "admin" ? "admin/graphql" : "graphql";
  return url.toString();
}

/**
 * Parses a response's body as JSON.
 * @param text - The body.
 * @returns The JSON, or the text when it isn't JSON.
 */
function parseBody(text: string): JsonValue {
  try {
    const json: JsonValue = JSON.parse(text);
    return json;
  } catch {
    return text;
  }
}

/**
 * Checks whether a JSON value is an object.
 * @param value - The value.
 */
function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Checks whether a JSON value is a GraphQL error with a message.
 * @param value - The value.
 */
function isResponseError(value: JsonValue): value is GraphQLResponseError {
  return isJsonObject(value) && typeof value.message === "string";
}

/**
 * Reads a GraphQL response from a body: an object with `data` or with a list of `errors`.
 * @param body - The parsed body.
 * @returns The response, or `undefined` when the body isn't a GraphQL response.
 */
function readResponse(body: JsonValue) {
  if (!isJsonObject(body)) {
    return;
  }

  const { data, errors, extensions } = body;
  const responseErrors =
    Array.isArray(errors) && errors.every(isResponseError) ? errors : undefined;

  if (responseErrors === undefined && !("data" in body)) {
    return;
  }

  return {
    data,
    errors: responseErrors ?? [],
    extensions: isJsonObject(extensions) ? extensions : undefined,
  };
}

/**
 * A Ky-based client for one GraphQL API of a Commerce instance.
 *
 * - SaaS, `endpoint: "storefront"` (the default): the storefront API, without credentials, which it rejects.
 * - SaaS, `endpoint: "admin"`: the Admin GraphQL API, with an IMS token.
 * - PaaS: the instance's GraphQL API, with IMS or integration credentials, or without.
 *
 * @example
 * ```ts
 * import { AdobeCommerceGraphQLClient } from "@adobe/aio-commerce-lib-api";
 *
 * const commerce = new AdobeCommerceGraphQLClient({ flavor: "saas", baseUrl, store: "default" });
 * const result = await commerce.execute({ query: "{ storeConfig { store_code } }" });
 * ```
 */
export class AdobeCommerceGraphQLClient {
  /** The configuration the client was created with. */
  public readonly config: Readonly<CommerceGraphQLConfig>;

  /** The URL the client sends its requests to. */
  public readonly url: string;

  /** The Ky instance that sends the requests, with the credentials and the `Store` header. */
  protected readonly httpClient: KyInstance;

  /**
   * Creates a client for one GraphQL API of a Commerce instance.
   * @param config - The instance, the API, the credentials, the store view and the Ky options.
   */
  public constructor(config: CommerceGraphQLConfig) {
    const beforeRequest: BeforeRequestHook[] = [];

    if (config.auth !== undefined) {
      beforeRequest.push(
        buildAuthBeforeRequestHook(config.flavor, config.auth),
      );
    }

    const { store } = config;

    if (store !== undefined) {
      beforeRequest.push(({ request }) => {
        request.headers.set("Store", store);
      });
    }

    this.config = Object.freeze(config);
    this.url = getGraphQLUrl(config);
    this.httpClient = optionallyExtendKy(
      createKy({ hooks: { beforeRequest } }),
      config.fetchOptions,
    );
  }

  /**
   * Sends a GraphQL request as a POST and reads its response. Ky's own errors, such as a network
   * failure or a timeout, are thrown as they are.
   *
   * @param request - The document, its variables and the operation to run.
   * @param options - `signal` aborts the request.
   *
   * @returns `{ ok: true }` with the response's `data` and `extensions`, or `{ ok: false }` with a
   * {@link CommerceGraphQLError} when the response has errors, is an HTTP error, or isn't a GraphQL
   * response.
   */
  public async execute(
    request: GraphQLRequest,
    options: { signal?: AbortSignal } = {},
  ): Promise<CommerceGraphQLResult> {
    const response = await this.httpClient.post(this.url, {
      json: request,
      signal: options.signal,
      throwHttpErrors: false,
    });

    return readResult(response.status, response.ok, await response.text());
  }
}

/**
 * Turns a response into the result of a GraphQL request.
 * @param status - The HTTP status of the response.
 * @param ok - Whether the status is a success.
 * @param text - The response's body.
 */
function readResult(
  status: number,
  ok: boolean,
  text: string,
): CommerceGraphQLResult {
  const body = parseBody(text);
  const graphql = readResponse(body);

  if (graphql === undefined || (!ok && graphql.errors.length === 0)) {
    const code = ok ? "INVALID_RESPONSE" : "HTTP";
    const message = ok
      ? "Commerce answered with something that isn't a GraphQL response."
      : `Commerce answered with HTTP ${status}.`;

    return {
      error: new CommerceGraphQLError(message, { body, code, status }),
      ok: false,
      status,
    };
  }

  const [first] = graphql.errors;

  if (first === undefined) {
    return {
      data: graphql.data ?? null,
      extensions: graphql.extensions,
      ok: true,
      status,
    };
  }

  const code = readErrorCode(first);

  return {
    error: new CommerceGraphQLError(first.message, {
      body,
      code,
      data: graphql.data,
      errors: graphql.errors,
      status,
    }),
    ok: false,
    status,
  };
}
