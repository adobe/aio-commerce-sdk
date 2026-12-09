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

import ConfigUnset from "#commands/app/config/unset/index";
import { runJson } from "#test/fixtures/run-command";
import {
  CONFIG_PATH,
  serveConfig,
  setupBusinessConfigTest,
  WEBSITE_ID,
} from "#test/setup/business-config";
import { camsRequests } from "#test/setup/cams";

setupBusinessConfigTest();

describe("aio commerce app config unset", () => {
  test("removes the scope's own value", async () => {
    const requests = serveConfig();

    const { exitCode, json } = await runJson(ConfigUnset, [
      "api_url",
      "--scope",
      "base",
      "--yes",
    ]);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({ name: "api_url", outcome: "unset" });
    await expect(
      requests.find((request) => request.method === "PATCH")?.json(),
    ).resolves.toEqual({
      config: [{ name: "api_url", value: null }],
      scopeId: WEBSITE_ID,
    });
  });

  test("changes nothing when the value comes from a parent scope", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigUnset, [
      "carrier",
      "--scope",
      "base",
      "--yes",
    ]);

    expect(exitCode).toBe(0);
    expect(json.outcome).toBe("unchanged");
    expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
  });

  test("fails with confirmation-required without --yes or a terminal", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigUnset, [
      "api_url",
      "--scope",
      "base",
    ]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("confirmation-required");
    expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
  });

  test("--dry-run previews the change without it", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigUnset, [
      "api_url",
      "--scope",
      "base",
      "--dry-run",
    ]);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      changes: [{ action: "unset", id: "api_url" }],
      dryRun: true,
    });
    expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
  });
});
