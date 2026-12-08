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

/** A header as the user types it: a name, a colon and the value. */
const HEADER = /^(?<name>[!#$%&'*+.^`|~\w-]+):\s*(?<value>.*)$/u;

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
 * Creates a ky hook that sets the user's headers on each request, after the hooks of the client
 * set its own, so a header the user passes replaces the client's, `Authorization` included.
 *
 * @param headers - The headers from `--header`.
 */
export function setHeaders(headers: Headers) {
  return ({ request }: { request: Request }) => {
    for (const [name, value] of headers) {
      request.headers.set(name, value);
    }
  };
}
