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

import { parseDuration } from "#base/duration";

describe("parseDuration", () => {
  test.each([
    ["90s", 90_000],
    ["20m", 1_200_000],
    ["1h", 3_600_000],
  ])("parses %s as %d ms", (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  test.each(["0s", "5", "1.5h", "10d", ""])("rejects %j", (input) => {
    expect(() => parseDuration(input)).toThrow("Expected a duration");
  });
});
