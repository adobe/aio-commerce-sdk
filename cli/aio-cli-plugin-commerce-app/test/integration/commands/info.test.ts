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
import { mkdtemp } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import { HttpResponse } from "msw";
import { beforeEach, describe, expect, inject, test, vi } from "vitest";

import Info from "#commands/commerce/app/info";
import Sync from "#commands/commerce/app/sync";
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
import { linkPackage } from "#test/fixtures/lib-app";
import {
  fixtureFiles,
  NPM_LOCK,
  writeProjectFiles,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type { runPackageManagerProcess } from "#project/package-manager-process";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() =>
    Promise.resolve(true),
  ),
}));
/* oxlint-enable landmines/no-test-doubles */

const AIO_CLI_VERSION: string = createRequire(import.meta.url)(
  "@adobe/aio-cli/package.json",
).version;

setupCamsTest();

const AIO_INFO_STEP = /^◇ .*`aio info`$/mu;
const AIO_APP_INFO_STEP = /^◇ .*`aio app info`$/mu;

/** The plugin's own `node_modules/.bin`, with the `aio` of its devDependency. */
const BIN_DIR = new URL("../../../node_modules/.bin", import.meta.url).pathname;

// The tests run the real `aio`, which takes seconds to start, longer still when other suites run.
// oxlint-disable-next-line landmines/no-flake-masking -- the real aio CLI takes seconds to start, more on a busy CI runner.
describe("aio commerce app info", { timeout: 30_000 }, () => {
  beforeEach(async () => {
    linkPackage(projectDir);
    await writeProjectFiles(projectDir, {
      ...NPM_LOCK,
      ...(await fixtureFiles("info")),
      "app.config.yaml": [
        "extensions:",
        "  commerce/extensibility/1:",
        "    $include: src/commerce-extensibility-1/ext.config.yaml",
        "",
      ].join("\n"),
      "package.json": [
        "{",
        '  "name": "my-app",',
        '  "version": "1.0.0"',
        "}",
        "",
      ].join("\n"),
      "src/commerce-extensibility-1/actions/customer-login.js": [
        "export function main() {",
        "  return {};",
        "}",
        "",
      ].join("\n"),
      "src/commerce-extensibility-1/ext.config.yaml": [
        "runtimeManifest:",
        "  packages:",
        "    events:",
        "      actions:",
        "        customer-login:",
        "          function: actions/customer-login.js",
        '          web: "no"',
        "          inputs:",
        "            LOG_LEVEL: debug",
        "            API_SECRET: p8e-client-secret",
        "",
      ].join("\n"),
    });
    await runCommand(Sync);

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
        "@adobe/aio-commerce-lib-app": inject("libAppVersion"),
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
        "eventing.commerce[].events[].fields": 2,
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
              actions: [{ name: "customer-login", web: false }],
              name: "events",
            },
            {
              actions: [
                { name: "app-config", web: true },
                { name: "association", web: true },
                { name: "installation", web: true },
              ],
              name: "app-management",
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
          message: expect.any(String),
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
        message: expect.stringContaining("ENOENT"),
      },
    });
    expect(info.appBuilder.extensionPoints).toEqual({
      error: {
        code: "aio-command-failed",
        message: expect.stringContaining("ENOENT"),
      },
    });
  });

  test("off a terminal, prints a line per step and each section without a box, and asks to attach the app config", async () => {
    const { exitCode, stdout } = await runCommand(Info);

    expect(exitCode).toBe(0);
    expect(stdout).not.toContain("◒");
    expect(stdout).toMatch(AIO_INFO_STEP);
    expect(stdout).toMatch(AIO_APP_INFO_STEP);
    expect(stdout).not.toContain("╭");
    for (const fact of [
      "app-management/installation",
      "events/customer-login",
      "run-1",
      "run-2",
    ]) {
      expect(stdout).toContain(fact);
    }
    expect(stdout.trimEnd().split("\n").at(-1)).toContain(
      "app.commerce.config.ts",
    );
  });
});
