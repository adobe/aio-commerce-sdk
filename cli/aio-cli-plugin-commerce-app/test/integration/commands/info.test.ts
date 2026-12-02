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
import { useFakePackageManager } from "#test/fixtures/package-manager";
import {
  fixtureFiles,
  NPM_LOCK,
  writeProjectFiles,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

useFakePackageManager();

setupCamsTest();

describe("aio commerce app info", () => {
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

    // aio's app config loader reads these secrets with the App Builder config.
    vi.stubEnv("AIO_RUNTIME_AUTH", "s3cr3t-auth");
    vi.stubEnv("AIO_RUNTIME_NAMESPACE", "1234-myapp-stage");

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
            version: "0.0.0",
          },
        ],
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

  test("reports a fact it can't read as its error and still exits with 0", async () => {
    await writeProjectFiles(projectDir, {
      "app.config.yaml": [
        "extensions:",
        "  commerce/extensibility/1: 1",
        "",
      ].join("\n"),
    });

    const { exitCode, stdout } = await runCommand(Info, ["--json"]);

    expect(exitCode).toBe(0);
    const info = JSON.parse(stdout);
    expect(info.appBuilder.extensionPoints).toEqual({
      error: { code: "invalid-project-file", message: expect.any(String) },
    });
  });

  test("off a terminal, prints each section without a spinner or a box, and asks to attach the app config", async () => {
    const { exitCode, stdout } = await runCommand(Info);

    expect(exitCode).toBe(0);
    expect(stdout).not.toContain("◒");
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
