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

import ConfigGet from "#commands/app/config/get/index";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  serveConfig,
  setupBusinessConfigTest,
} from "#test/setup/business-config";

setupBusinessConfigTest();

describe("aio commerce app config get", () => {
  test("prints each value of a multiple list on its own line", async () => {
    serveConfig();

    const { exitCode, stdout } = await runCommand(ConfigGet, [
      "regions",
      "--scope",
      "base",
    ]);

    expect(exitCode).toBe(0);
    expect(stdout).toBe(["eu", "us", ""].join("\n"));
  });

  test("returns the value with where it comes from", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigGet, ["carrier"]);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      name: "carrier",
      origin: { code: "global", level: "global" },
      value: "air",
    });
  });

  test("fails with invalid-input for a field the schema doesn't have", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigGet, ["missing"]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("invalid-input");
    expect(json.error.details.invalid).toEqual([
      {
        allowed: ["api_url", "api_key", "carrier", "regions", "enabled"],
        input: "key",
        value: "missing",
      },
    ]);
  });
});
