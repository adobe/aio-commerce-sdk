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

import * as v from "valibot";

import type { JsonObject, JsonValue } from "type-fest";

/** The newline a body ends with, which the output's own newline replaces. */
const LAST_NEWLINE = /\n$/u;

/** Any JSON value. */
export const JsonValueSchema: v.GenericSchema<JsonValue> = v.lazy(() =>
  v.union([
    v.string(),
    v.number(),
    v.boolean(),
    v.null(),
    v.array(JsonValueSchema),
    v.record(v.string(), JsonValueSchema),
  ]),
);

/** Text that holds JSON, parsed. */
export const JsonTextSchema = v.pipe(
  v.string(),
  v.parseJson(),
  JsonValueSchema,
);

/** A JSON object's values. valibot's `record` alone takes an array too, as an object of indexes. */
export const JsonRecordSchema = v.pipe(
  v.custom<object>(
    (input) =>
      typeof input === "object" && input !== null && !Array.isArray(input),
  ),
  v.record(v.string(), JsonValueSchema),
);

/**
 * Checks whether a JSON value is an object.
 * @param value - The value.
 */
export function isJsonObject(
  value: JsonValue | undefined,
): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses a response's body: its JSON, its text when it isn't JSON, or `null` when it is empty.
 *
 * @param text - The body.
 */
export function parseBody(text: string) {
  if (text === "") {
    return null;
  }

  const json = v.safeParse(JsonTextSchema, text);
  return json.success ? json.output : text;
}

/**
 * A response's body as human output prints it: JSON indented by two spaces, as `api graphql`
 * prints its answer, and any other text as it came, without its last newline.
 *
 * @param text - The body.
 */
export function formatBody(text: string) {
  const json = v.safeParse(JsonTextSchema, text);

  return json.success
    ? JSON.stringify(json.output, null, 2)
    : text.replace(LAST_NEWLINE, "");
}
