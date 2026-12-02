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

const PROBLEM_CONTENT_TYPE = "application/problem+json";

/**
 * The HTTP statuses that can succeed when the same request is sent again. They are the statuses
 * that CAMS itself treats as retryable when it calls an app (`ApiException.RETRYABLE_APP_STATUSES`).
 */
export const RETRYABLE_STATUSES = [408, 425, 429, 500, 502, 503, 504];

/**
 * Tells whether the same request can succeed later: the `retryable` flag of the answer when it has
 * one, otherwise whether its status is one of {@link RETRYABLE_STATUSES}.
 */
export function isRetryableAnswer(
  status: number,
  retryable: boolean | undefined,
) {
  return retryable ?? RETRYABLE_STATUSES.includes(status);
}

/**
 * Who refused a request: `service` for a problem of CAMS itself, answered as
 * `application/problem+json`, and `app` for an error of the app that CAMS passed through as
 * `application/json`.
 */
export type CamsErrorOrigin = "service" | "app";

/**
 * The JSON object of an error answer, with the fields that CAMS problems and app errors carry typed
 * and the rest kept as they came. A field of another type counts as absent.
 */
const ErrorBodySchema = v.looseObject({
  code: v.fallback(v.optional(v.string()), undefined),
  detail: v.fallback(v.optional(v.string()), undefined),
  message: v.fallback(v.optional(v.string()), undefined),
  retryable: v.fallback(v.optional(v.boolean()), undefined),
});

/** The text of an error answer, read as the JSON object of {@link ErrorBodySchema}. */
const ErrorBodyTextSchema = v.pipe(v.string(), v.parseJson(), ErrorBodySchema);

/** What CAMS answered to a request that failed with an error status. */
export type ErrorAnswer = {
  status: number;
  origin: CamsErrorOrigin | undefined;
  code: string | undefined;
  message: string;
  retryable: boolean;

  /**
   * The body read with {@link ErrorBodySchema}, or an empty object when it is not a JSON object.
   */
  body: v.InferOutput<typeof ErrorBodySchema>;
};

/** Reads the error answer of a response with an error status. */
export async function readErrorAnswer(
  response: Response,
): Promise<ErrorAnswer> {
  const text = await response
    .clone()
    .text()
    .then((body) => body.trim())
    .catch(() => "");

  const parsed = v.safeParse(ErrorBodyTextSchema, text);
  const json = parsed.success ? parsed.output : undefined;
  const { code, detail, message, retryable } = json ?? {};
  const contentType = response.headers.get("content-type") ?? "";
  const isProblem = contentType.includes(PROBLEM_CONTENT_TYPE);

  let origin: CamsErrorOrigin | undefined;

  if (isProblem) {
    origin = "service";
  } else if (code !== undefined && message !== undefined) {
    origin = "app";
  }

  return {
    body: json ?? {},
    code,
    message: json ? (message ?? detail ?? "") : text,
    origin,
    retryable: isRetryableAnswer(response.status, retryable),
    status: response.status,
  };
}
