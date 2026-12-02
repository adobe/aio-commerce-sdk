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

import { isRetryableAnswer } from "#lib/retry";

const PROBLEM_CONTENT_TYPE = "application/problem+json";

/**
 * Who refused a request: `service` for a problem of CAMS itself, answered as
 * `application/problem+json`, and `app` for an error of the app that CAMS passed through as
 * `application/json`.
 */
export type CamsErrorOrigin = "service" | "app";

/** What CAMS answered to a request that failed with an error status. */
export type ErrorAnswer = {
  status: number;
  origin: CamsErrorOrigin | undefined;
  code: string | undefined;
  message: string;
  retryable: boolean;

  /** The JSON body, or an empty object when the body is not a JSON object. */
  body: Record<string, unknown>;
};

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads the body as a JSON object, or returns `undefined` when it is not one. */
function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const json: unknown = JSON.parse(text);

    if (isJsonObject(json)) {
      return json;
    }
  } catch {
    // The body is not JSON, so its text is the message.
  }

  return undefined;
}

/** Reads the error answer of a response with an error status. */
export async function readErrorAnswer(
  response: Response,
): Promise<ErrorAnswer> {
  const body = await response
    .clone()
    .text()
    .catch(() => "");

  const text = body.trim();

  const json = parseObject(text);
  const { code, detail, message, retryable } = json ?? {};
  const contentType = response.headers.get("content-type") ?? "";
  const isProblem = contentType.includes(PROBLEM_CONTENT_TYPE);

  const isAppError =
    !isProblem && typeof code === "string" && typeof message === "string";

  let origin: CamsErrorOrigin | undefined;

  if (isProblem) {
    origin = "service";
  } else if (isAppError) {
    origin = "app";
  }

  const textOfJson = [message, detail].find(
    (value): value is string => typeof value === "string",
  );

  return {
    body: json ?? {},
    code: typeof code === "string" ? code : undefined,
    message: json ? (textOfJson ?? "") : text,
    origin,
    retryable: isRetryableAnswer(response.status, retryable),
    status: response.status,
  };
}
