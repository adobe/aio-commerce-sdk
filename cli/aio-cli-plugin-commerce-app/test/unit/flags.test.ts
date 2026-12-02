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

import { Parser } from "@oclif/core";
import { describe, expect, test } from "vitest";

import { followFlags } from "#cams/lifecycle-commands";

describe("--timeout", () => {
  test.each([
    ["90s", 90_000],
    ["20m", 1_200_000],
    ["1h", 3_600_000],
  ])("parses %s as %d ms", async (input, expected) => {
    const { flags } = await Parser.parse(["--timeout", input], {
      flags: followFlags,
    });

    expect(flags.timeout).toBe(expected);
  });

  test.each(["0s", "5", "1.5h", "10d", ""])("rejects %j", async (input) => {
    await expect(
      Parser.parse(["--timeout", input], { flags: followFlags }),
    ).rejects.toThrow();
  });
});
