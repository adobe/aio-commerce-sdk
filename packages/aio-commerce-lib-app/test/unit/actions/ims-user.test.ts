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

import { readImsUserId } from "#actions/ims-user";

function tokenWith(payload: string) {
  return `Bearer header.${Buffer.from(payload).toString("base64url")}.sig`;
}

describe("readImsUserId", () => {
  test("reads the user id claim of the bearer token", () => {
    expect(
      readImsUserId({
        authorization: tokenWith(JSON.stringify({ user_id: "u@AdobeID" })),
      }),
    ).toBe("u@AdobeID");
  });

  test.each([
    ["no headers", undefined],
    ["no authorization", {}],
    ["a token without a payload", { authorization: "Bearer opaque" }],
    ["a payload that is not JSON", { authorization: tokenWith("nope") }],
    ["a payload that is not an object", { authorization: tokenWith("1") }],
    [
      "a payload without a user id",
      { authorization: tokenWith(JSON.stringify({ sub: "x" })) },
    ],
    [
      "a blank user id",
      { authorization: tokenWith(JSON.stringify({ user_id: " " })) },
    ],
  ])("returns undefined for %s", (_, headers) => {
    expect(readImsUserId(headers)).toBeUndefined();
  });
});
