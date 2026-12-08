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

import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import { HTTPError, NetworkError, TimeoutError } from "ky";

import { readErrorAnswer } from "#lib/answer";
import { CAMS_REQUEST_TIMEOUT_MS } from "#lib/config";
import { CamsClientError, toCamsResponseError } from "#lib/errors";

import type { ResponsePromise } from "ky";
import type * as v from "valibot";
import type { ErrorAnswer } from "#lib/answer";

/**
 * Checks a value of an answer against the schema.
 *
 * @throws A {@link CamsClientError} If the value does not match the schema.
 */
export function parseBody<TSchema extends v.GenericSchema>(
  schema: TSchema,
  body: unknown,
): v.InferOutput<TSchema> {
  try {
    return parseOrThrow(schema, body);
  } catch (error) {
    throw new CamsClientError(
      "The Commerce App Management Service sent an unexpected answer",
      { cause: error },
    );
  }
}

/**
 * Reads the JSON body of a response and checks it against the schema.
 *
 * @throws A {@link CamsClientError} If the body is not JSON or does not match the schema.
 */
export async function readBody<TSchema extends v.GenericSchema>(
  schema: TSchema,
  response: Response,
): Promise<v.InferOutput<TSchema>> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw new CamsClientError(
      "The answer of the Commerce App Management Service was cut off",
      { cause: error, retryable: true },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (error) {
    throw new CamsClientError(
      "The Commerce App Management Service sent an answer that is not JSON",
      { cause: error },
    );
  }

  return parseBody(schema, body);
}

/**
 * Waits for the answer of a request and reads it. An error answer that `readError` turns into an
 * outcome is returned as that outcome.
 *
 * @param request - The request sent with the HTTP client.
 * @param read - Reads an answer with a success status.
 * @param readError - Reads an error answer as an outcome, or returns `undefined` when it is not
 * one.
 *
 * @throws A {@link CamsClientError} If the request got no answer, the answer is an error that is
 * not an outcome, or the answer does not have the expected shape.
 */
export async function send<TAnswer, TOutcome = never>(
  request: ResponsePromise,
  read: (response: Response) => Promise<TAnswer>,
  readError?: (answer: ErrorAnswer) => TOutcome | undefined,
): Promise<TAnswer | TOutcome> {
  let response: Response;
  try {
    response = await request;
  } catch (error) {
    if (error instanceof TimeoutError) {
      throw new CamsClientError(
        `The Commerce App Management Service did not answer within ${CAMS_REQUEST_TIMEOUT_MS / 1000} seconds`,
        { cause: error, retryable: true },
      );
    }

    if (error instanceof NetworkError) {
      throw new CamsClientError(
        "The Commerce App Management Service could not be reached",
        { cause: error, retryable: true },
      );
    }

    if (!(error instanceof HTTPError)) {
      throw error;
    }

    const answer = readErrorAnswer(error);
    const outcome = readError?.(answer);

    if (outcome !== undefined) {
      return outcome;
    }

    throw toCamsResponseError(error, answer);
  }

  return await read(response);
}
