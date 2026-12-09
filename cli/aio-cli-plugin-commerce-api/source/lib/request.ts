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

import { readFile } from "node:fs/promises";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import * as v from "valibot";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type { JsonValue } from "type-fest";

/** The name a failed request's error gives the service. */
const COMMERCE = "Commerce";

/** A placeholder in Commerce's message: %1 for a list of parameters, %name for a map. */
const PLACEHOLDER = /%(?<key>\w+)/gu;

/** Where the token of a request comes from: aio's login, or an Authorization of `--header`. */
export type TokenSource = "header" | "login";

/**
 * Where the token of a request comes from.
 *
 * @param headers - The headers of `--header`.
 */
export const tokenSource = (headers: Headers): TokenSource =>
  headers.has("authorization") ? "header" : "login";

/** Why Commerce refused a request: it didn't take the token, or the token has no access. */
export type Refusal = "unauthenticated" | "forbidden";

/** The possible causes of a refusal, which Commerce can't tell for sure, by token source. */
const REFUSAL_CAUSES: Record<TokenSource, Record<Refusal, string>> = {
  header: {
    forbidden:
      "Does the token you gave with --header have access to this instance and this API?",
    unauthenticated:
      "Is the token you gave with --header still valid, and for the organization that owns the instance?",
  },
  login: {
    forbidden: "Does your login have access to this instance and this API?",
    unauthenticated:
      "Is your aio login still valid, and for the organization that owns the instance?",
  },
};

/** The refusal each HTTP status stands for. */
const STATUS_REFUSALS = new Map<number, Refusal>([
  [401, "unauthenticated"],
  [403, "forbidden"],
]);

/**
 * The possible causes of a refusal, empty for a request that wasn't refused.
 *
 * @param refusal - The refusal, if any.
 * @param token - Where the request's token came from.
 */
export function refusalCauses(
  refusal: Refusal | undefined,
  token: TokenSource,
) {
  return refusal === undefined ? [] : [REFUSAL_CAUSES[token][refusal]];
}

/** Commerce's REST error body: a message whose %1 or %name placeholders take the parameters. */
const RestErrorSchema = v.object({
  message: v.string(),
  parameters: v.optional(
    v.union([v.array(v.unknown()), v.record(v.string(), v.unknown())]),
  ),
});

/**
 * Reads an input that is either the value itself or `@` and the path of a file that holds it.
 *
 * @param input - The name of the flag or argument, for the error's details.
 * @param value - What the user gave.
 *
 * @throws A {@link CommandError} `invalid-input` If the file can't be read.
 */
export async function readInput(input: string, value: string) {
  if (!value.startsWith("@")) {
    return value;
  }

  const path = value.slice(1);

  try {
    return await readFile(path, "utf-8");
  } catch (error) {
    throw new CommandError(
      {
        code: "invalid-input",
        details: { input, value },
        exit: "usage",
        message: `Can't read ${path}.`,
        rows: [["Error", stringifyError(error)]],
      },
      { cause: error },
    );
  }
}

/**
 * Commerce's message in a REST error body, with its placeholders filled in.
 *
 * @param body - The response's body, as parsed JSON or text.
 * @returns The message, or `undefined` when the body isn't a REST error.
 */
function readCommerceMessage(body: JsonValue) {
  const parsed = v.safeParse(RestErrorSchema, body);

  if (!parsed.success) {
    return;
  }

  const { message, parameters = [] } = parsed.output;
  const values = Array.isArray(parameters)
    ? Object.fromEntries(parameters.map((value, index) => [index + 1, value]))
    : parameters;

  return message.replaceAll(PLACEHOLDER, (placeholder, key: string) => {
    const value = values[key];
    return value === undefined ? placeholder : String(value);
  });
}

/**
 * The row and the detail that say how often a request was tried again before it failed, or
 * nothing when it was sent once.
 *
 * @param retries - How often the request was tried again.
 */
function retriesFacts(retries = 0) {
  return retries === 0
    ? { details: {}, rows: [] }
    : { details: { retries }, rows: [["Retries", String(retries)] as const] };
}

/**
 * The error of a request that Commerce answered with an HTTP error: exit 3 for a 404, else 1, with
 * Commerce's own message as a row and the status and body in the details. A 401 or 403 names its
 * possible causes, which depend on where the token came from.
 *
 * @param response - The status, its text, the body as parsed JSON or text, how often the request
 * was tried again, and where its token came from.
 */
export function requestFailed({
  status,
  statusText,
  body,
  retries,
  token,
}: {
  status: number;
  statusText?: string;
  body: JsonValue;
  retries?: number;
  token: TokenSource;
}) {
  const message = readCommerceMessage(body);
  const tried = retriesFacts(retries);
  const rows: Row[] = [
    ...(message === undefined ? [] : [[COMMERCE, message] as const]),
    ...tried.rows,
  ];

  return new CommandError({
    code: "commerce-request-failed",
    details: {
      body,
      service: { code: String(status), message, name: COMMERCE },
      status,
      ...tried.details,
    },
    exit: status === 404 ? "not-found" : "failed",
    possibleCauses: refusalCauses(STATUS_REFUSALS.get(status), token),
    message: `Commerce answered with HTTP ${[status, statusText].filter(Boolean).join(" ")}.`,
    rows,
  });
}

/**
 * The error of a request that got no answer, such as a network failure, a timeout or a redirect,
 * which the command never follows so the token stays with the instance.
 *
 * @param error - What the request threw.
 * @param sent - Whether the request may have changed something, so sending it again could repeat
 * it, and how often it was tried again.
 */
export function unreachable(
  error: unknown,
  sent: { mayHaveChanged: boolean; retries?: number },
) {
  const tried = retriesFacts(sent.retries);

  return new CommandError(
    {
      code: "commerce-unreachable",
      details: tried.details,
      hint: sent.mayHaveChanged
        ? "The request may have reached Commerce. Check what it would have changed before you send it again."
        : "Check the instance's base URL and your network, then try again.",
      message: "Commerce didn't answer the request.",
      rows: [["Error", stringifyError(error)], ...tried.rows],
    },
    { cause: error },
  );
}
