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
import { cp, mkdtemp } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import { HttpResponse } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";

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
import { FIXTURES_DIR } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

const AIO_CLI_VERSION: string = createRequire(import.meta.url)(
  "@adobe/aio-cli/package.json",
).version;

setupCamsTest();

/** The plugin's own `node_modules/.bin`, with the `aio` of its devDependency. */
const BIN_DIR = new URL("../../../node_modules/.bin", import.meta.url).pathname;

// The tests run the real `aio`, which takes seconds to start, longer still when other suites run.
// oxlint-disable-next-line landmines/no-flake-masking -- the real aio CLI takes seconds to start, more on a busy CI runner.
describe("aio commerce app info", { timeout: 30_000 }, () => {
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
            description: "A webhook.",
            env: ["paas"],
            label: "Webhook",
            webhook: {
              batch_name: "my_app",
              hook_name: "my_hook",
              method: "POST",
              url: "https://example.com/webhook",
              webhook_method: "plugin.method",
              webhook_type: "after",
            },
          },
        ],
      },
    });
    for (const folder of ["projects/npm", "info/project"]) {
      // biome-ignore lint/performance/noAwaitInLoops: The later folder overwrites the earlier one.
      await cp(join(FIXTURES_DIR, folder), projectDir, { recursive: true });
    }

    // `info` runs the real `aio info` and `aio app info`. They read secrets from these variables,
    // and the user's aio plugins from the data folder, which the test leaves empty.
    vi.stubEnv("PATH", `${BIN_DIR}${delimiter}${process.env.PATH}`);
    vi.stubEnv("AIO_DATA_DIR", await mkdtemp(join(tmpdir(), "aio-data-")));
    vi.stubEnv("AIO_RUNTIME_AUTH", "s3cr3t-auth");
    vi.stubEnv("AIO_RUNTIME_NAMESPACE", "1234-myapp-stage");
    vi.stubEnv("HTTPS_PROXY", "http://user:proxy-password@proxy.example.com");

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
    serve("get", "/upgrades", () =>
      HttpResponse.json(run("run-2", "succeeded")),
    );
  });

  test("prints only the facts it names as one JSON document", async () => {
    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    for (const unnamed of [
      "proxy-password",
      "p8e-client-secret",
      "s3cr3t-auth",
      "1234-myapp-stage",
      "LOG_LEVEL",
    ]) {
      expect(stdout).not.toContain(unnamed);
    }

    const info = JSON.parse(stdout);
    expect(info.versions).toEqual({
      aio: {
        os: expect.any(String),
        plugins: expect.arrayContaining([
          { name: "@adobe/aio-cli", type: "core", version: AIO_CLI_VERSION },
          expect.objectContaining({
            name: "@adobe/aio-cli-plugin-app",
            type: "core",
          }),
        ]),
        version: AIO_CLI_VERSION,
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
    vi.stubEnv("PATH", await mkdtemp(join(tmpdir(), "no-aio-")));

    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    const info = JSON.parse(stdout);
    expect(info.versions.aio).toEqual({
      error: {
        code: "aio-command-failed",
        message: "`aio info --json` failed (ENOENT).",
      },
    });
    expect(info.appBuilder.extensionPoints).toEqual({
      error: {
        code: "aio-command-failed",
        message: "`aio app info --json` failed (ENOENT).",
      },
    });
  });

  test("off a terminal, prints a line per step and each section without a box, and asks to attach the app config", async () => {
    const { exitCode, stdout } = await runCommand(Info);

    expect(exitCode).toBe(0);
    expect(stdout).not.toContain("◒");
    expect(stdout).toContain("◇  Ran `aio info`\n");
    expect(stdout).toContain("◇  Ran `aio app info`\n");
    expect(stdout).toContain("◇  Ran the live checks\n");
    expect(stdout).not.toContain("╭");
    expect(stdout).toContain(
      "│    - app-management/installation (web action)\n",
    );
    expect(stdout).toContain("│    - events/customer-login\n");
    expect(stdout).toContain("│  Latest runs: install run-1, upgrade run-2\n");
    expect(stdout).toContain(
      "When you contact support, attach app.commerce.config.ts along with this output.",
    );
  });
});
