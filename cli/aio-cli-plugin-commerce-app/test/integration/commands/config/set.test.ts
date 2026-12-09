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

import { HttpResponse, http } from "msw";
import { describe, expect, test, vi } from "vitest";

import ConfigSet from "#commands/app/config/set/index";
import { INSTANCE_URL, ORG_ID } from "#test/fixtures/cams";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  CONFIG_PATH,
  CONFIG_URL,
  serveConfig,
  setupBusinessConfigTest,
  WEBSITE_ID,
} from "#test/setup/business-config";
import { camsRequests, camsServer } from "#test/setup/cams";

setupBusinessConfigTest();

/** The body of the PATCH request among `requests`. */
async function readPatch(requests: Request[]) {
  return await requests.find((request) => request.method === "PATCH")?.json();
}

describe("aio commerce app config set", () => {
  test.each([
    { argv: ["enabled", "true"], value: true },
    { argv: ["carrier", "ground"], value: "ground" },
    { argv: ["regions", "us"], value: ["us"] },
    {
      argv: ["api_url", "https://us.example.com"],
      value: "https://us.example.com",
    },
  ])("sets $argv as the field's type", async ({ argv, value }) => {
    const requests = serveConfig();

    const { exitCode, json } = await runJson(ConfigSet, [
      ...argv,
      "--scope",
      "base",
    ]);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({ name: argv[0], outcome: "set", value });
    await expect(readPatch(requests)).resolves.toEqual({
      config: [{ name: argv[0], value }],
      scopeId: WEBSITE_ID,
    });
  });

  test("never returns a password value", async () => {
    const requests = serveConfig();

    const { exitCode, json } = await runJson(ConfigSet, ["api_key", "s3cret"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      name: "api_key",
      outcome: "set",
      scope: expect.objectContaining({ code: "global" }),
    });
    await expect(readPatch(requests)).resolves.toMatchObject({
      config: [{ name: "api_key", value: "s3cret" }],
    });
  });

  test("changes nothing when the scope already has the value", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigSet, [
      "regions",
      "eu",
      "us",
      "--scope",
      "base",
    ]);

    expect(exitCode).toBe(0);
    expect(json.outcome).toBe("unchanged");
    expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
  });

  test.each([
    { argv: ["enabled", "yes"], value: "yes" },
    { argv: ["regions", "eu", "mars"], value: "mars" },
    { argv: ["api_url", "notaurl"], value: "notaurl" },
  ])(
    "fails with invalid-input before any change for $argv",
    async ({ argv, value }) => {
      serveConfig();

      const { exitCode, json } = await runJson(ConfigSet, argv);

      expect(exitCode).toBe(2);
      expect(json.error.code).toBe("invalid-input");
      expect(json.error.details.invalid).toMatchObject([
        { input: "value", value },
      ]);
      expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
    },
  );

  test("fails with invalid-input for several values of a field that takes one", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigSet, ["api_url", "a", "b"]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("invalid-input");
    expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
  });

  test("reads the value from stdin for -", async () => {
    const requests = serveConfig();

    const { exitCode } = await runJson(ConfigSet, ["api_key", "-"], {
      stdin: "s3cret two\n",
    });

    expect(exitCode).toBe(0);
    await expect(readPatch(requests)).resolves.toMatchObject({
      config: [{ name: "api_key", value: "s3cret two" }],
    });
  });

  test("fails with missing-input before any request without VALUE or a terminal", async () => {
    const { exitCode, json } = await runJson(ConfigSet, ["api_url"]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("missing-input");
    expect(camsRequests).toEqual([]);
  });

  test("asks for a missing value on a terminal", async () => {
    vi.stubEnv("CI", undefined);
    const requests = serveConfig();

    const { exitCode } = await runCommand(ConfigSet, ["api_key"], {
      keys: "s3cret\r",
      terminal: true,
    });

    expect(exitCode).toBe(0);
    await expect(readPatch(requests)).resolves.toMatchObject({
      config: [{ name: "api_key", value: "s3cret" }],
    });
  });

  test.each([
    { keys: "https://us.example.com\r", value: "https://us.example.com" },
    { keys: "\r", value: "https://eu.example.com" },
  ])(
    "saves $value when the prompt for a value the scope has gets $keys",
    async ({ keys, value }) => {
      vi.stubEnv("CI", undefined);
      const requests = serveConfig();

      const { exitCode } = await runCommand(ConfigSet, ["api_url"], {
        keys,
        terminal: true,
      });

      expect(exitCode).toBe(0);
      await expect(readPatch(requests)).resolves.toMatchObject({
        config: [{ name: "api_url", value }],
      });
    },
  );

  test("fails with invalid-input when the app refuses the value", async () => {
    serveConfig();
    camsServer.use(
      http.patch(CONFIG_URL, () =>
        HttpResponse.json(
          {
            issues: [{ message: "The host is not allowed" }],
            message: "Invalid configuration",
          },
          { status: 400 },
        ),
      ),
    );

    const { exitCode, json } = await runJson(ConfigSet, [
      "api_url",
      "https://refused.example.com",
    ]);

    expect(exitCode).toBe(2);
    expect(json.error).toMatchObject({
      code: "invalid-input",
      details: {
        issues: ["The host is not allowed"],
        service: { code: "400", message: "Invalid configuration" },
      },
    });
  });

  test("--dry-run previews the change without it", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigSet, [
      "enabled",
      "true",
      "--scope",
      "base",
      "--dry-run",
    ]);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      changes: [{ action: "set", id: "enabled", resource: "config-value" }],
      dryRun: true,
      target: {
        instance: { baseUrl: INSTANCE_URL, type: "paas" },
        org: ORG_ID,
        scope: { id: WEBSITE_ID },
        workspace: { id: "ws-1", name: "Stage" },
      },
    });
    expect(camsRequests).not.toContain(`PATCH ${CONFIG_PATH}`);
  });
});
