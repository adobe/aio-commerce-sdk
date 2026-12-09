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

import { createCamsHandler } from "@aio-commerce-sdk/cams-client/testing";
import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { HttpResponse } from "msw";
import { beforeEach, describe, expect, inject, test, vi } from "vitest";

import Info from "#commands/app/info/index";
import Sync from "#commands/app/sync/index";
import pluginPackage from "#package.json" with { type: "json" };
import { extension, INSTANCE_URL, ORG_ID, run } from "#test/fixtures/cams";
import {
  APP_PROJECT,
  fixtureFiles,
  NPM_LOCK,
  writeProjectFiles,
} from "#test/fixtures/project";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  setupCamsTest,
} from "#test/setup/cams";
import { useFakePackageManager } from "#test/setup/package-manager";

useFakePackageManager();

const cams = setupCamsTest();

describe("aio commerce app info", () => {
  beforeEach(async () => {
    await writeProjectFiles(cams.projectDir, {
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
    serveAssociation();
    await runCommand(Sync);
    camsRequests.length = 0;

    // aio's app config loader reads these secrets with the App Builder config.
    vi.stubEnv("AIO_RUNTIME_AUTH", "s3cr3t-auth");
    vi.stubEnv("AIO_RUNTIME_NAMESPACE", "1234-myapp-stage");

    camsServer.use(
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(
          extension("UPGRADE_AVAILABLE", [
            { attemptId: "run-1", seq: 1, status: "INSTALLING" },
            { seq: 2, status: "INSTALLED" },
            { seq: 3, status: "UPGRADE_AVAILABLE" },
          ]),
        ),
      ),
      createCamsHandler("get", "/v1/extensions/ext-1/upgrades", () =>
        HttpResponse.json(run("run-2", "succeeded")),
      ),
    );
  });

  test("prints only the facts it names as one JSON document", async () => {
    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    for (const unnamed of [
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
        plugins: [
          {
            name: "@adobe/aio-cli-plugin-commerce-app",
            type: "core",
            version: pluginPackage.version,
          },
        ],
      },
      libraries: {
        "@adobe/aio-commerce-lib-app": inject("libAppVersion"),
      },
      node: process.versions.node,
      packageManager: "npm",
      plugins: { "@adobe/aio-cli-plugin-commerce-app": pluginPackage.version },
    });
    expect(info.project).toEqual({
      appConfigFile: "app.commerce.config.ts",
      format: "ts",
      root: realpathSync(cams.projectDir),
    });
    expect(info.appConfig).toEqual({
      metadata: { displayName: "My App", id: "my-app", version: "1.0.0" },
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
      instance: { baseUrl: INSTANCE_URL, type: "paas" },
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
      counts: { failed: 1, passed: 10, skipped: 0, warning: 1 },
      problems: [
        {
          message: expect.any(String),
          name: "plugin-app",
          status: "failed",
        },
        {
          message: expect.any(String),
          name: "lifecycle",
          status: "warning",
        },
      ],
    });
  });

  test("reports a fact it can't read as its error and still exits with 0", async () => {
    await writeProjectFiles(cams.projectDir, {
      "app.config.yaml": [
        "extensions:",
        "  commerce/extensibility/1: 1",
        "",
      ].join("\n"),
      "deno.lock": "{}\n",
    });

    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    const info = JSON.parse(stdout);
    expect(info.appBuilder.extensionPoints).toEqual({
      error: { code: "invalid-project-file", message: expect.any(String) },
    });
    expect(info.versions.packageManager).toEqual({
      error: {
        code: "unsupported-package-manager",
        message: expect.any(String),
      },
    });
  });

  test("prints the actions, the latest runs and the app config file", async () => {
    const { exitCode, stdout } = await runCommand(Info);

    expect(exitCode).toBe(0);
    for (const fact of [
      "app-management/installation",
      "events/customer-login",
      "my-app",
      "run-1",
      "run-2",
    ]) {
      expect(stdout).toContain(fact);
    }
    expect(stdout).toContain("app.commerce.config.ts");
  });

  test("reports the app config as unreadable and exits with 0 when the project's dependencies are not installed", async () => {
    await withTempFiles({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      const { exitCode, json } = await withChdir(projectDir, () =>
        runJson(Info),
      );

      expect(exitCode).toBe(0);
      expect(json.project.root).toBe(realpathSync(projectDir));
      expect(json.appConfig.error.code).toBe("lib-app-not-installed");
      expect(json.cams.associated).toBe(true);
    });
  });
});
