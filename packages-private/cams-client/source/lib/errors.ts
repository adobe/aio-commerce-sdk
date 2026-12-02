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
import { HTTP_CONFLICT } from "@adobe/aio-commerce-lib-core/responses";
import { TimeoutError } from "ky";

import { CAMS_REQUEST_TIMEOUT_MS } from "#lib/config";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceSdkErrorBaseOptions } from "@adobe/aio-commerce-lib-core/error";
import type { HTTPError } from "ky";
import type { CamsErrorOrigin, ErrorAnswer } from "#lib/answer";

/** The request that CAMS answered with an error: its method and its path, without the host. */
export type CamsRequest = {
  method: string;
  path: string;
};

/** Options for {@link CamsClientError}. */
type CamsClientErrorOptions = CommerceSdkErrorBaseOptions & {
  /** Whether repeating the same request later can succeed. Defaults to `false`. */
  retryable?: boolean;

  /** The HTTP status of the answer. */
  status?: number;

  /** The machine-readable code of the answer, for example `commerce-access-denied`. */
  code?: string;

  /** Whether CAMS or the app refused the request. */
  origin?: CamsErrorOrigin;

  /** The request that CAMS answered with an error. */
  request?: CamsRequest;

  /** The kind of Commerce instance the request was made for, when it names one. */
  commerceEnv?: CommerceEnv;
};

/**
 * Error of every failure while talking to the Commerce App Management Service (CAMS): the user
 * token cannot be read, CAMS cannot be reached or does not answer in time, it answers with an error
 * that is not one of the documented outcomes of the call, or its answer does not have the expected
 * shape.
 */
export class CamsClientError extends CommerceSdkErrorBase {
  public static override readonly [CommerceSdkErrorBase.brandKey]: symbol =
    Symbol.for("@adobe/aio-commerce-sdk/CamsClientError");

  /** Whether repeating the same request later can succeed. */
  public readonly retryable: boolean;

  /** The HTTP status of the answer, when CAMS answered. */
  public readonly status: number | undefined;

  /** The machine-readable code of the answer, when it has one. */
  public readonly code: string | undefined;

  /**
   * Whether CAMS refused the request itself (`service`, an `application/problem+json` answer) or
   * passed through an error of the app (`app`, an `application/json` answer). `undefined` when the
   * answer is neither, for example a gateway error.
   */
  public readonly origin: CamsErrorOrigin | undefined;

  /** The request that CAMS answered with an error, when CAMS answered. */
  public readonly request: CamsRequest | undefined;

  /** The kind of Commerce instance the request was made for, when it names one. */
  public readonly commerceEnv: CommerceEnv | undefined;

  public constructor(message: string, options: CamsClientErrorOptions = {}) {
    const {
      retryable = false,
      status,
      code,
      origin,
      request,
      commerceEnv,
      ...rest
    } = options;
    super(message, rest);

    this.retryable = retryable;
    this.status = status;
    this.code = code;
    this.origin = origin;
    this.request = request;
    this.commerceEnv = commerceEnv;
  }
}

/** Thrown when CAMS refuses a request with a 409 that is not an outcome of the call. Its `code` tells why. */
export class CamsConflictError extends CamsClientError {
  public static override readonly [CommerceSdkErrorBase.brandKey]: symbol =
    Symbol.for("@adobe/aio-commerce-sdk/CamsConflictError");
}

/**
 * Builds the error for an answer with an error status.
 * @param error - The error ky threw for the answer.
 * @param answer - The error answer read from its body.
 * @param commerceEnv - The kind of Commerce instance the request was made for, if any.
 */
export function toCamsResponseError(
  error: HTTPError,
  answer: ErrorAnswer,
  commerceEnv: CommerceEnv | undefined,
) {
  const { status, statusText } = error.response;
  const answered = [status, statusText].filter(Boolean).join(" ");
  const message =
    answer.message ||
    `The Commerce App Management Service answered with HTTP ${answered}`;

  const options = {
    cause: error,
    code: answer.code,
    commerceEnv,
    origin: answer.origin,
    request: {
      method: error.request.method,
      path: new URL(error.request.url).pathname,
    },
    retryable: answer.retryable,
    status,
  };

  if (status === HTTP_CONFLICT) {
    return new CamsConflictError(message, options);
  }

  return new CamsClientError(message, options);
}

/**
 * Builds the error for a request that got no answer: a timeout or a network failure. Any other
 * error, such as an abort or a {@link CamsClientError} from the token, is returned as it is.
 */
export function toCamsRequestError(error: unknown) {
  if (error instanceof TimeoutError) {
    return new CamsClientError(
      `The Commerce App Management Service did not answer within ${CAMS_REQUEST_TIMEOUT_MS / 1000} seconds`,
      { cause: error, retryable: true },
    );
  }

  if (error instanceof TypeError) {
    return new CamsClientError(
      "The Commerce App Management Service could not be reached",
      { cause: error, retryable: true },
    );
  }

  return error;
}
