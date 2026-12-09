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

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  deleteAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";
import { createCamsHandler } from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, test, vi } from "vitest";

import Doctor from "#commands/app/doctor/index";
import Sync from "#commands/app/sync/index";
import { extension, INSTANCE_URL } from "#test/fixtures/cams";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  bindProject,
  camsServer,
  readBinding,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
} from "#test/setup/cams";
import { useFakePackageManager } from "#test/setup/package-manager";

import type { ExtensionStatus } from "@aio-commerce-sdk/cams-client";

useFakePackageManager();

const cams = setupCamsTest();

const LIVE_CHECKS = [
  "workspace",
  "login",
  "association",
  "aio-instance",
  "lifecycle",
];

/** The aio CLI and plugin-app the tests run doctor in. */
const AIO_PLUGINS = {
  "@adobe/aio-cli": "11.2.0",
  "@adobe/aio-cli-plugin-app": "15.0.0",
};

/** Answers the npm registry's requests for the latest versions with `versions`, by package name. */
function serveLatestVersions(versions: Record<string, string>) {
  camsServer.use(
    http.get("https://registry.npmjs.org/@adobe/:name/latest", ({ params }) =>
      HttpResponse.json({ version: versions[`@adobe/${params.name}`] }),
    ),
  );
}

describe("aio commerce app doctor", () => {
  beforeEach(async () => {
    serveAssociation();
    serveLatestVersions(AIO_PLUGINS);
    await runCommand(Sync);
  });

  /** Answers the extension of the association with `currentStatus`. */
  const serveExtension = (currentStatus: ExtensionStatus) => () =>
    camsServer.use(
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(extension(currentStatus)),
      ),
    );

  test.each([
    {
      arrange: serveExtension("INSTALLED"),
      association: "passed",
      case: "an installed app",
      instance: "passed",
      lifecycle: "passed",
    },
    {
      arrange: serveExtension("UPGRADE_AVAILABLE"),
      association: "passed",
      case: "an app with an upgrade available",
      instance: "passed",
      lifecycle: "warning",
    },
    {
      arrange: serveExtension("ASSOCIATED"),
      association: "passed",
      case: "an associated app that isn't installed",
      instance: "passed",
      lifecycle: "warning",
    },
    {
      arrange: () => {
        serveNoAssociation();
        deleteAioConfig(cams.projectDir, "commerce.instance");
      },
      association: "warning",
      case: "a new app that isn't associated",
      instance: "skipped",
      lifecycle: "skipped",
    },
  ] as const)(
    "exits with 0 when no check fails, for $case",
    async ({ arrange, association, instance, lifecycle }) => {
      await arrange();

      const { exitCode, json } = await runJson(Doctor, [], {
        plugins: AIO_PLUGINS,
      });

      expect(exitCode).toBe(0);
      expect(
        json.checks.filter((check: { name: string }) =>
          [...LIVE_CHECKS, "plugin-app", "aio-updates"].includes(check.name),
        ),
      ).toMatchObject([
        { name: "plugin-app", status: "passed" },
        { name: "workspace", status: "passed" },
        { name: "login", status: "passed" },
        { name: "association", status: association },
        { name: "aio-instance", status: instance },
        { name: "lifecycle", status: lifecycle },
        { name: "aio-updates", status: "passed" },
      ]);
    },
  );

  test.each([
    {
      arrange: () =>
        serveLatestVersions({
          ...AIO_PLUGINS,
          "@adobe/aio-cli-plugin-app": "15.1.0",
        }),
      case: "plugin-app is behind its latest version",
      check: {
        next: [
          expect.objectContaining({
            command: ["npm", "install", "-g", "@adobe/aio-cli"],
          }),
        ],
      },
    },
    {
      arrange: () =>
        camsServer.use(
          http.get("https://registry.npmjs.org/@adobe/:name/latest", () =>
            HttpResponse.error(),
          ),
        ),
      case: "the npm registry can't be reached",
      check: {},
    },
  ])(
    "warns in the aio-updates check and exits with 0 when $case",
    async ({ arrange, check }) => {
      arrange();
      camsServer.use(
        createCamsHandler("get", "/v1/extensions/ext-1", () =>
          HttpResponse.json(extension("INSTALLED")),
        ),
      );

      const { exitCode, json } = await runJson(Doctor, [], {
        plugins: AIO_PLUGINS,
      });

      expect(exitCode).toBe(0);
      expect(json.checks).toContainEqual(
        expect.objectContaining({
          ...check,
          name: "aio-updates",
          status: "warning",
        }),
      );
    },
  );

  test.each([
    {
      arrange: () => {
        vi.stubEnv("AIO_PROJECT_ID", undefined);
        vi.stubEnv("AIO_PROJECT_ORG_IMS__ORG__ID", undefined);
        vi.stubEnv("AIO_PROJECT_WORKSPACE_ID", undefined);
        vi.stubEnv("AIO_PROJECT_WORKSPACE_NAME", undefined);
      },
      case: "no workspace is selected",
      checks: [
        {
          name: "workspace",
          remediation: expect.stringContaining("aio app use"),
          status: "failed",
        },
        { name: "login", status: "skipped" },
        { name: "association", status: "skipped" },
        { name: "aio-instance", status: "skipped" },
        { name: "lifecycle", status: "skipped" },
      ],
    },
  ])(
    "exits with 1 and skips the later checks when $case",
    async ({ arrange, checks }) => {
      arrange();

      const { exitCode, json } = await runJson(Doctor);

      expect(exitCode).toBe(1);
      expect(
        json.checks.filter((check: { name: string }) =>
          LIVE_CHECKS.includes(check.name),
        ),
      ).toMatchObject(checks);
    },
  );

  test("fails the association check when --instance names another instance", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(extension("INSTALLED")),
      ),
    );

    const { exitCode, json } = await runJson(Doctor, [
      "--instance",
      "https://other.example.com",
    ]);

    expect(exitCode).toBe(1);
    expect(json.checks).toContainEqual(
      expect.objectContaining({
        message: expect.stringContaining("https://other.example.com"),
        name: "association",
        status: "failed",
      }),
    );
  });

  test.each([
    {
      arrange: () => bindProject(cams.projectDir, "https://other.example.com"),
      binding: INSTANCE_URL,
      case: "another instance",
    },
    {
      arrange: () => deleteAioConfig(cams.projectDir, "commerce.instance"),
      binding: INSTANCE_URL,
      case: "no instance",
    },
    {
      arrange: serveNoAssociation,
      binding: undefined,
      case: "an instance and the workspace has no association",
    },
  ])(
    "fails the aio-instance check, which sync fixes, when .aio records $case",
    async ({ arrange, binding }) => {
      await arrange();
      camsServer.use(
        createCamsHandler("get", "/v1/extensions/ext-1", () =>
          HttpResponse.json(extension("INSTALLED")),
        ),
      );

      const { exitCode, json } = await runJson(Doctor);

      expect(exitCode).toBe(1);
      expect(json.checks).toContainEqual(
        expect.objectContaining({
          fix: { command: ["aio", "commerce", "app", "sync"] },
          name: "aio-instance",
          status: "failed",
        }),
      );

      await runCommand(Sync);

      expect(readBinding(cams.projectDir)).toBe(binding);
    },
  );
});

describe("aio commerce app sync", () => {
  test("warns with the next step and records the associated instance over an invalid .aio entry", async () => {
    await writeAioConfig(cams.projectDir, "commerce.instance", "invalid");
    serveAssociation();

    const { exitCode, stderr } = await runCommand(Sync);

    expect(exitCode).toBe(0);
    expect(stderr).toContain("aio config delete commerce.instance --local");
    expect(readBinding(cams.projectDir)).toBe(INSTANCE_URL);
  });

  test("warns and exits with 0 when .aio can't record the associated instance", async () => {
    const content = ["project: [", ""].join("\n");
    await writeFile(join(cams.projectDir, ".aio"), content);
    serveAssociation();

    const { exitCode, stderr } = await runCommand(Sync);

    expect(exitCode).toBe(0);
    expect(stderr).toContain(INSTANCE_URL);
    await expect(readFile(join(cams.projectDir, ".aio"), "utf8")).resolves.toBe(
      content,
    );
  });
});
