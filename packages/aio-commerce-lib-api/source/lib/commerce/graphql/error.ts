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

import { CommerceSdkErrorBase } from "@adobe/aio-commerce-lib-core/error";

import type { CommerceSdkErrorOptions } from "@adobe/aio-commerce-lib-core/error";
import type { JsonValue } from "type-fest";
import type { GraphQLResponseError } from "./types";

/**
 * Defines why a Commerce GraphQL request failed. A GraphQL error takes its code from the `category`
 * extension of the response's first error, which PaaS sends, else from its `code` or
 * `classification` extension, which SaaS services send. `HTTP` is an HTTP error without a GraphQL response, and
 * `INVALID_RESPONSE` a successful answer that isn't a GraphQL response, such as a login page.
 */
export type CommerceGraphQLErrorCode =
  | "UNAUTHENTICATED"
  | "UNAUTHORIZED"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "ALREADY_EXISTS"
  | "UNKNOWN"
  | "HTTP"
  | "INVALID_RESPONSE";

/** Defines the options of a {@link CommerceGraphQLError}. */
export type CommerceGraphQLErrorOptions = CommerceSdkErrorOptions<{
  code: CommerceGraphQLErrorCode;

  /** The HTTP status of the response. */
  status: number;

  /** The errors of the GraphQL response, empty when there is none. */
  errors?: readonly GraphQLResponseError[];

  /** The partial `data` of the GraphQL response. */
  data?: JsonValue;

  /** The response's body: its JSON when it is JSON, else its text. */
  body: JsonValue;
}>;

/** An error that a Commerce GraphQL request failed with. */
export class CommerceGraphQLError extends CommerceSdkErrorBase {
  public static override readonly [CommerceSdkErrorBase.brandKey]: symbol =
    Symbol.for("@adobe/aio-commerce-lib-api/CommerceGraphQLError");

  public readonly code: CommerceGraphQLErrorCode;
  public readonly status: number;
  public readonly errors: readonly GraphQLResponseError[];
  public readonly data?: JsonValue;
  /** The response's body: its JSON when it is JSON, else its text. */
  public readonly body: JsonValue;

  /**
   * Creates a new error of a Commerce GraphQL request.
   * @param message - What failed.
   * @param options - The code, the HTTP status, the response's errors and data, and its body.
   */
  public constructor(message: string, options: CommerceGraphQLErrorOptions) {
    const { code, status, errors, data, body, ...baseOptions } = options;
    super(message, baseOptions);

    this.code = code;
    this.status = status;
    this.errors = errors ?? [];
    this.data = data;
    this.body = body;
  }
}
