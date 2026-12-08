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

import { describe, expect, test } from "vitest";

import { readErrorAnswer } from "#lib/answer";

const PROBLEM = "application/problem+json";
const JSON_TYPE = "application/json";

describe(readErrorAnswer, () => {
  test.each([
    [
      "a problem of CAMS",
      409,
      PROBLEM,
      {
        code: "in-progress",
        detail: "The app is being installed.",
        retryable: true,
      },
      {
        body: {
          code: "in-progress",
          detail: "The app is being installed.",
          retryable: true,
        },
        code: "in-progress",
        message: "The app is being installed.",
        origin: "service",
        retryable: true,
        status: 409,
      },
    ],
    [
      "an error of the app",
      400,
      JSON_TYPE,
      { code: "validation-error", message: "Bad attempt id" },
      {
        body: { code: "validation-error", message: "Bad attempt id" },
        code: "validation-error",
        message: "Bad attempt id",
        origin: "app",
        retryable: false,
        status: 400,
      },
    ],
    [
      "JSON with a message and no code",
      503,
      JSON_TYPE,
      { message: "Try again later" },
      {
        body: { message: "Try again later" },
        code: undefined,
        message: "Try again later",
        origin: undefined,
        retryable: true,
        status: 503,
      },
    ],
    [
      "JSON without a message",
      500,
      JSON_TYPE,
      {},
      {
        body: {},
        code: undefined,
        message: "",
        origin: undefined,
        retryable: true,
        status: 500,
      },
    ],
    [
      "JSON whose fields have other types",
      503,
      PROBLEM,
      { code: 7, detail: "Busy", retryable: "false" },
      {
        body: { detail: "Busy" },
        code: undefined,
        message: "Busy",
        origin: "service",
        retryable: true,
        status: 503,
      },
    ],
    [
      "a body that is not JSON",
      504,
      "text/plain",
      "  Gateway timed out\n",
      {
        body: {},
        code: undefined,
        message: "Gateway timed out",
        origin: undefined,
        retryable: true,
        status: 504,
      },
    ],
  ])("reads %s", (_, status, contentType, data, expected) => {
    const response = new Response(null, {
      headers: { "Content-Type": contentType },
      status,
    });

    expect(readErrorAnswer({ data, response })).toEqual(expected);
  });

  // The statuses come from `ApiException.RETRYABLE_APP_STATUSES` of the CAMS service.
  test.each([
    [503, undefined, true],
    [501, undefined, false],
    [404, undefined, false],
    [400, true, true],
    [503, false, false],
  ])(
    "reads a %i answer with the flag %o as retryable: %s",
    (status, flag, expected) => {
      const response = new Response(null, { status });
      expect(
        readErrorAnswer({ data: { retryable: flag }, response }).retryable,
      ).toBe(expected);
    },
  );
});
