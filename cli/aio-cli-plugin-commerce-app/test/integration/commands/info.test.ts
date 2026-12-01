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

import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { HttpResponse } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { runAioProcess } from "#aio-process";
import Info from "#commands/commerce/app/info";
import {
  camsRequests,
  extension,
  INSTANCE_URL,
  ORG_ID,
  projectDir,
  run,
  serve,
  serveAssociation,
  setupCamsTest,
} from "#test/fixtures/cams";
import { APP_CONFIG, installLibApp } from "#test/fixtures/lib-app";
import { runCommand } from "#test/fixtures/run-command";

// `info` runs `aio info` and `aio app info` in a process, which the tests replace with their saved output.
vi.mock("#aio-process", () => ({ runAioProcess: vi.fn() }));

const FIXTURES = new URL("../../fixtures/info/", import.meta.url).pathname;

setupCamsTest();

beforeEach(async () => {
  installLibApp(projectDir, {
    config: {
      ...APP_CONFIG,
      eventing: {
        commerce: [
          {
            events: [
              { fields: [{ name: "id" }], name: "observer.customer_login" },
              { fields: [], name: "observer.customer_logout" },
            ],
            provider: { label: "Provider" },
          },
        ],
      },
      webhooks: [
        {
          env: ["paas"],
          label: "Webhook",
          webhook: { method: "plugin.method" },
        },
      ],
    },
  });
  await writeFile(join(projectDir, "package-lock.json"), "{}\n");

  vi.mocked(runAioProcess).mockReset();
  vi.mocked(runAioProcess).mockImplementation(async (args) =>
    readFile(
      join(
        FIXTURES,
        args[0] === "info" ? "aio-info.json" : "aio-app-info.json",
      ),
      "utf8",
    ),
  );

  serveAssociation();
  serve("get", "", () =>
    HttpResponse.json(
      extension("UPGRADE_AVAILABLE", [
        { attemptId: "run-1", seq: 1, status: "INSTALLING" },
        { seq: 2, status: "INSTALLED" },
        { seq: 3, status: "UPGRADE_AVAILABLE" },
      ]),
    ),
  );
  serve("get", "/upgrades", () => HttpResponse.json(run("run-2", "succeeded")));
});

describe("aio commerce app info", () => {
  test("prints only the facts it names as one JSON document", async () => {
    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    for (const unnamed of [
      "proxy-password",
      "p8e-client-secret",
      "s3cr3t-webhook-path",
      "1234-myapp-stage",
      "LOG_LEVEL",
    ]) {
      expect(stdout).not.toContain(unnamed);
    }

    const info = JSON.parse(stdout);
    expect(info.versions).toEqual({
      aio: {
        os: "macOS 26.6.2",
        plugins: [
          { name: "@adobe/aio-cli", type: "core", version: "11.2.0" },
          {
            name: "@adobe/aio-cli-plugin-app",
            type: "core",
            version: "14.10.0",
          },
          {
            name: "@adobe/aio-cli-plugin-commerce",
            type: "user",
            version: "1.0.0",
          },
          {
            name: "@adobe/aio-cli-plugin-commerce-app",
            type: "user",
            version: "1.0.0",
          },
        ],
        version: "11.2.0",
      },
      libraries: {
        "@adobe/aio-commerce-lib-app": "2.3.0",
        "@adobe/aio-commerce-lib-config": "1.9.0",
      },
      node: process.versions.node,
      packageManager: "npm",
      plugins: { "@adobe/aio-cli-plugin-commerce-app": "0.0.0" },
    });
    expect(info.project).toEqual({
      appConfigFile: "app.commerce.config.ts",
      format: "ts",
      root: realpathSync(projectDir),
    });
    expect(info.appConfig).toEqual({
      counts: {
        "eventing.commerce": 1,
        "eventing.commerce[].events": 2,
        "eventing.commerce[].events[].fields": 1,
        webhooks: 1,
      },
      domains: ["eventing", "webhooks"],
    });
    expect(info.appBuilder).toEqual({
      extensionPoints: [
        {
          id: "commerce/extensibility/1",
          packages: [
            {
              actions: [{ name: "installation", web: true }],
              name: "app-management",
            },
            {
              actions: [{ name: "customer-login", web: false }],
              name: "events",
            },
          ],
        },
        { id: "application", packages: [] },
      ],
      workspace: { orgId: ORG_ID, projectId: "project-1", workspaceId: "ws-1" },
    });
    expect(info.cams).toEqual({
      associated: true,
      extensionId: "ext-1",
      instance: { baseUrl: INSTANCE_URL, env: "paas" },
      latestRuns: { install: "run-1", upgrade: "run-2" },
      status: "UPGRADE_AVAILABLE",
      version: "1.0.0",
    });
    expect(camsRequests).toEqual([
      "GET /v1/workspaces/ws-1/extensions",
      "GET /v1/extensions/ext-1",
      "GET /v1/extensions/ext-1/upgrades",
    ]);
    expect(info.doctor).toEqual({
      counts: { fail: 0, pass: 7, skip: 0, warn: 1 },
      problems: [
        {
          message:
            "The app is installed, and an upgrade is available. Version 1.0.0.",
          name: "lifecycle",
          status: "warn",
        },
      ],
    });
  });

  test("reports what aio can't tell and still exits with 0", async () => {
    vi.mocked(runAioProcess).mockRejectedValue(
      Object.assign(new Error("Command failed: aio info --json"), { code: 1 }),
    );

    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    const info = JSON.parse(stdout);
    expect(info.versions.aio).toEqual({
      error: {
        code: "aio-command-failed",
        message: "`aio info --json` failed (1).",
      },
    });
    expect(info.appBuilder.extensionPoints).toEqual({
      error: {
        code: "aio-command-failed",
        message: "`aio app info --json` failed (1).",
      },
    });
  });

  test("prints each section for people and asks to attach the app config", async () => {
    const { exitCode, stdout } = await runCommand(Info);

    expect(exitCode).toBe(0);
    expect(stdout).toContain("  - app-management/installation (web action)");
    expect(stdout).toContain("  - events/customer-login\n");
    expect(stdout).toContain("Latest runs: install run-1, upgrade run-2");
    expect(stdout).toContain(
      "When you contact support, attach app.commerce.config.ts along with this output.",
    );
  });
});
