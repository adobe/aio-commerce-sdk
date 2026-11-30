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

import { HTTP_NO_CONTENT } from "@adobe/aio-commerce-lib-core/responses";
import * as v from "valibot";

import { CamsClientError } from "#lib/errors";

import type { ResponsePromise } from "ky";

/**
 * Reads the JSON body of an answer and checks it against the schema.
 * @throws A {@link CamsClientError} If the body is not JSON or does not match the schema.
 */
async function parseBody<TSchema extends v.GenericSchema, TBody = unknown>(
  schema: TSchema,
  body: TBody,
): Promise<v.InferOutput<TSchema>> {
  const parsed = v.safeParse(schema, body);

  if (!parsed.success) {
    throw new CamsClientError(
      "The Commerce App Management Service sent an unexpected answer",
      { cause: new v.ValiError(parsed.issues) },
    );
  }

  return parsed.output;
}

/**
 * Reads the JSON body of a response and checks it against the schema.
 * @throws A {@link CamsClientError} If the body is not JSON or does not match the schema.
 */
export async function readAndParseBody<TSchema extends v.GenericSchema>(
  schema: TSchema,
  request: ResponsePromise | Response,
): Promise<v.InferOutput<TSchema>> {
  const response = await request;
  try {
    return parseBody(schema, await response.json());
  } catch (error) {
    throw new CamsClientError(
      "The Commerce App Management Service sent an answer that is not JSON",
      { cause: error },
    );
  }
}

/**
 * Reads the JSON body of a response and checks it against the schema, or returns `null` when the
 * response is a 204 without a body.
 * @throws A {@link CamsClientError} If the body is not JSON or does not match the schema.
 */
export async function readAndParseOptionalBody<TSchema extends v.GenericSchema>(
  schema: TSchema,
  request: ResponsePromise | Response,
): Promise<v.InferOutput<TSchema> | null> {
  const response = await request;
  if (response.status === HTTP_NO_CONTENT) {
    return null;
  }

  return await readAndParseBody(schema, response);
}
