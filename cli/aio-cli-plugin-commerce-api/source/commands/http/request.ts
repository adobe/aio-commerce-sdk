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

import { JsonTextSchema, JsonValueSchema } from "#lib/json";

import type { JsonValue } from "type-fest";

/** The methods `http` sends, in any case. */
export const MethodSchema = v.pipe(
  v.string(),
  v.toUpperCase(),
  v.picklist(
    ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
    "Expected GET, POST, PUT, PATCH, DELETE or HEAD.",
  ),
);

/** A header as the user types it: a name, a colon and the value. */
const HEADER = /^(?<name>[!#$%&'*+.^`|~\w-]+):\s*(?<value>.*)$/u;

/** A leading slash and API version, which the client's root already holds. */
const ROOT_PREFIX = /^\/*(?:V1(?:\/|(?=[?#]|$)))?/iu;

/**
 * Resolves a path against the client's root, and refuses one that leaves it, so the token goes
 * only to the instance's REST API.
 *
 * @param path - The path as the user typed it, with or without a leading `/` or `V1/`.
 * @param root - The client's root, such as `https://shop.example.com/rest/all/V1/`.
 *
 * @returns The path relative to the root, with its query, as the client takes it.
 * @throws A {@link CommandError} `invalid-input` If the path leaves the root.
 */
export function resolvePath(path: string, root: string) {
  const relative = path.replace(ROOT_PREFIX, "");
  const url = new URL(relative, root);

  if (
    url.origin !== new URL(root).origin ||
    !url.href.startsWith(root) ||
    url.hash !== ""
  ) {
    throw new CommandError({
      code: "invalid-input",
      details: { input: "path", value: path },
      exit: "usage",
      hint: "Give a path under the REST API, such as products/<SKU> or V1/orders.",
      message: `${path} is not a path under ${root}.`,
    });
  }

  return url.href.slice(root.length);
}

/**
 * Parses `--header` values into headers.
 *
 * @param values - Each value as `NAME:VALUE`.
 *
 * @throws A {@link CommandError} `invalid-input` If a value has no name or colon.
 */
export function parseHeaders(values: readonly string[]) {
  const headers = new Headers();

  for (const value of values) {
    const groups = HEADER.exec(value)?.groups;

    if (groups?.name === undefined) {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "header", value },
        exit: "usage",
        hint: "Write a header as NAME:VALUE, such as Content-Type:application/json.",
        message: `${value} is not a header.`,
      });
    }

    headers.append(groups.name, groups.value ?? "");
  }

  return headers;
}

/**
 * Parses a response's body: its JSON, its text when it isn't JSON, or `null` when it is empty.
 *
 * @param text - The body.
 */
export function parseBody(text: string): JsonValue {
  if (text === "") {
    return null;
  }

  const json = v.safeParse(JsonTextSchema, text);
  return json.success ? json.output : text;
}

/**
 * Reads the body ky put in the `data` of an `HTTPError`.
 * @param data - The JSON, the text, or `undefined` for an empty body.
 * @returns The JSON, the text when it isn't JSON, or `null` when there's no body.
 */
export function readErrorData(data: unknown): JsonValue {
  if (typeof data === "string") {
    return parseBody(data);
  }

  const json = v.safeParse(JsonValueSchema, data);
  return json.success ? json.output : null;
}
