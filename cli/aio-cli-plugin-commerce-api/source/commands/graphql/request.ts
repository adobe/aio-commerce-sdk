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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import * as v from "valibot";

import { JsonRecordSchema, JsonTextSchema } from "#lib/json";
import { readInput } from "#lib/request";

import type { GraphQLRequest } from "@adobe/aio-commerce-lib-api";

/** A GraphQL POST body, which the query argument may give instead of a bare document. */
const RequestBodySchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({
    operationName: v.optional(v.string()),
    query: v.string(),
    variables: v.optional(JsonRecordSchema),
  }),
);

/** The values of `--variables`: a JSON object. */
const VariablesSchema = v.pipe(v.string(), v.parseJson(), JsonRecordSchema);

/** A `--field` value: the variable's name, `=` and its value. */
const FIELD = /^(?<name>[^=]+)=(?<value>.*)$/su;

/**
 * Reads the values `--variables` gives.
 *
 * @param value - The JSON object, or `@` and the path of a file that holds one.
 *
 * @throws A {@link CommandError} `invalid-input` If the file can't be read or the value isn't a
 * JSON object.
 */
async function readVariables(value: string) {
  const variables = v.safeParse(
    VariablesSchema,
    await readInput("variables", value),
  );

  if (!variables.success) {
    throw new CommandError({
      code: "invalid-input",
      details: { input: "variables", value },
      exit: "usage",
      message:
        '--variables takes a JSON object, such as \'{"sku":"MB01"}\', or @ and the path of a file that holds one.',
    });
  }

  return variables.output;
}

/**
 * Reads one `--field` value, as {@link readFields} does.
 *
 * @param field - The value as `NAME=VALUE`.
 *
 * @returns The variable's name and value.
 */
async function readField(field: string) {
  const groups = FIELD.exec(field)?.groups;

  if (groups?.name === undefined || groups.value === undefined) {
    throw new CommandError({
      code: "invalid-input",
      details: { input: "field", value: field },
      exit: "usage",
      hint: "Write a field as NAME=VALUE, such as sku=MB01 or pageSize=20.",
      message: `${field} is not a field.`,
    });
  }

  const { name, value } = groups;

  if (value.startsWith("@")) {
    return [name, await readInput("field", value)] as const;
  }

  const json = v.safeParse(JsonTextSchema, value);
  return [name, json.success ? json.output : value] as const;
}

/**
 * Reads the values `--field` gives: a value that is JSON, such as `2`, `true` or `{"a":1}`, as
 * that JSON, `@` and a path as the file's text, and any other value as a string.
 *
 * @param fields - Each value as `NAME=VALUE`.
 *
 * @throws A {@link CommandError} `invalid-input` If a value has no name or `=`, or a file can't be
 * read.
 */
async function readFields(fields: readonly string[]) {
  const entries = await Promise.all(fields.map(readField));
  return Object.fromEntries(entries);
}

/**
 * Reads the request the argument and the flags give: the document or the JSON body, then the
 * variables of `--variables` and `--field`, each overriding the ones before, and the operation.
 *
 * @param query - The argument: a document, a JSON body, or `@` and a file that holds either.
 * @param flags - `--variables`, `--field` and `--operation`.
 *
 * @throws A {@link CommandError} `invalid-input` If a file can't be read or a value is invalid.
 */
export async function readRequest(
  query: string,
  flags: { field?: string[]; operation?: string; variables?: string },
) {
  const text = await readInput("query", query);
  const body = v.safeParse(RequestBodySchema, text);
  const request: GraphQLRequest = body.success ? body.output : { query: text };

  if (flags.variables !== undefined) {
    request.variables = {
      ...request.variables,
      ...(await readVariables(flags.variables)),
    };
  }

  if (flags.field !== undefined) {
    request.variables = {
      ...request.variables,
      ...(await readFields(flags.field)),
    };
  }

  if (flags.operation !== undefined) {
    request.operationName = flags.operation;
  }

  return request;
}
