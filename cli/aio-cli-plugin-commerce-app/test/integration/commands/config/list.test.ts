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

import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { HttpResponse, http } from "msw";
import { describe, expect, test, vi } from "vitest";

import ConfigList from "#commands/app/config/list/index";
import { ORG_ID, TOKEN } from "#test/fixtures/cams";
import { runJson } from "#test/fixtures/run-command";
import {
  CONFIG_PATH,
  CONFIG_URL,
  SCHEMA,
  serveConfig,
  setupBusinessConfigTest,
  WEBSITE_ID,
  WEBSITE_VALUES,
} from "#test/setup/business-config";
import { camsRequests, camsServer } from "#test/setup/cams";

const cams = setupBusinessConfigTest();

describe("aio commerce app config list", () => {
  test("reads the values at the scope for the instance's type", async () => {
    const requests = serveConfig();

    const { exitCode, json } = await runJson(ConfigList, [
      "--scope",
      "website:base",
    ]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      scope: {
        code: "base",
        id: WEBSITE_ID,
        label: "Main Website",
        level: "website",
      },
      values: WEBSITE_VALUES,
    });
    const [request] = requests;
    const url = new URL(request?.url ?? "");
    expect(url.searchParams.get("scopeId")).toBe(WEBSITE_ID);
    expect(url.searchParams.get("commerceEnv")).toBe("paas");
    expect(request?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(request?.headers.get("x-gw-ims-org-id")).toBe(ORG_ID);
  });

  test("lists the values in the schema's order, whatever order the app answers", async () => {
    serveConfig(WEBSITE_VALUES.toReversed());

    const { json } = await runJson(ConfigList);

    expect(json.values.map(({ name }: { name: string }) => name)).toEqual(
      SCHEMA.map(({ name }) => name),
    );
  });

  test.each([
    { scope: "base", id: WEBSITE_ID },
    { scope: WEBSITE_ID, id: WEBSITE_ID },
    { scope: "store_view:default", id: "store-view-default" },
  ])("resolves --scope $scope to its id", async ({ scope, id }) => {
    const requests = serveConfig();

    const { exitCode } = await runJson(ConfigList, ["--scope", scope]);

    expect(exitCode).toBe(0);
    expect(new URL(requests[0]?.url ?? "").searchParams.get("scopeId")).toBe(
      id,
    );
  });

  test("fails with invalid-input when several scopes have the code", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigList, [
      "--scope",
      "default",
    ]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("invalid-input");
    expect(json.error.details.invalid).toEqual([
      {
        allowed: ["website:default", "store_view:default"],
        input: "scope",
        value: "default",
      },
    ]);
    expect(camsRequests).not.toContain(`GET ${CONFIG_PATH}`);
  });

  test("fails with scope-not-found when no scope matches", async () => {
    serveConfig();

    const { exitCode, json } = await runJson(ConfigList, [
      "--scope",
      "missing",
    ]);

    expect(exitCode).toBe(3);
    expect(json.error.code).toBe("scope-not-found");
    expect(
      json.error.details.scopes.map(({ id }: { id: string }) => id),
    ).toEqual([
      "global-id",
      WEBSITE_ID,
      "website-default",
      "store-view-default",
    ]);
    expect(camsRequests).not.toContain(`GET ${CONFIG_PATH}`);
  });

  test("fails with missing-input before any request when no instance resolves", async () => {
    await writeFile(join(cams.projectDir, ".aio"), "{}\n");

    const { exitCode, json } = await runJson(ConfigList);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("missing-input");
    expect(camsRequests).toEqual([]);
  });

  test("fails with workspace-not-selected when the project has no Runtime namespace", async () => {
    vi.stubEnv("AIO_RUNTIME_NAMESPACE", "");

    const { exitCode, json } = await runJson(ConfigList);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("workspace-not-selected");
    expect(camsRequests).toEqual([]);
  });

  test("fails with business-config-missing when the app config has no config actions", async () => {
    await writeFile(
      join(cams.projectDir, "src/commerce-backend-ui-2/ext.config.yaml"),
      "runtimeManifest:\n  packages: {}\n",
    );

    const { exitCode, json } = await runJson(ConfigList);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("business-config-missing");
    expect(camsRequests).toEqual([]);
  });

  test.each([
    { status: 404, code: "business-config-not-deployed", retryable: false },
    { status: 403, code: "business-config-access-denied", retryable: false },
    { status: 503, code: "business-config-request-failed", retryable: true },
  ])(
    "maps an HTTP $status from the app to $code",
    async ({ status, code, retryable }) => {
      camsServer.use(
        http.get(CONFIG_URL, () =>
          HttpResponse.json({ error: "denied" }, { status }),
        ),
      );

      const { exitCode, json } = await runJson(ConfigList);

      expect(exitCode).toBe(1);
      expect(json.error).toMatchObject({
        code,
        details: { service: { code: String(status) } },
        retryable,
      });
    },
  );

  test("asks whether the login is a user of the workspace's organization when the app refuses it", async () => {
    camsServer.use(
      http.get(CONFIG_URL, () =>
        HttpResponse.json({ error: "denied" }, { status: 401 }),
      ),
    );

    const { json } = await runJson(ConfigList);

    expect(json.error).toMatchObject({
      code: "business-config-access-denied",
      possibleCauses: [expect.any(String)],
    });
  });

  test("fails with business-config-request-failed when the app answers in an unknown shape", async () => {
    camsServer.use(
      http.get(CONFIG_URL, () => HttpResponse.json({ values: [] })),
    );

    const { exitCode, json } = await runJson(ConfigList);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("business-config-request-failed");
  });
});
