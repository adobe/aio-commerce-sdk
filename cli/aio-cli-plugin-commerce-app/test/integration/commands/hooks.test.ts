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

import { HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import PostAppDeploy from "#commands/commerce/app/hooks/post-app-deploy";
import PreAppBuild from "#commands/commerce/app/hooks/pre-app-build";
import PreAppDev from "#commands/commerce/app/hooks/pre-app-dev";
import PreAppRun from "#commands/commerce/app/hooks/pre-app-run";
import {
  projectDir as camsProjectDir,
  camsRequests,
  planPreview,
  problem,
  run,
  serve,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
} from "#test/fixtures/cams";
import { APP_CONFIG, installLibApp } from "#test/fixtures/lib-app";
import {
  filesOf,
  fixtureFiles,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type { ExtensionNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { runPackageManagerProcess } from "#project/package-manager-process";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() => true),
}));
/* oxlint-enable landmines/no-test-doubles */

function extension(
  id: string,
  options: Partial<ExtensionNeeds> = {},
): ExtensionNeeds {
  return {
    extConfigPath: `src/${id.replaceAll("/", "-")}/ext.config.yaml`,
    extensionPointId: id,
    hooks: {
      "pre-app-build": `aio commerce app hooks pre-app-build --extension ${id}`,
    },
    obsoleteInputs: [],
    packages: {},
    view: [],
    workerProcess: [],
    ...options,
  };
}

const EXTENSIBILITY = extension("commerce/extensibility/1");
const BACKEND_UI = extension("commerce/backend-ui/2", {
  view: ["index.html"],
  web: "web-src",
});

describe("aio commerce app hooks pre-app-build", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("EXTENSION", undefined);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("syncs the extension point and sets NODE_ENV=production when its Admin UI has a view", async () => {
    const description = { extensions: [BACKEND_UI, EXTENSIBILITY] };

    await withProject({}, { description }, async (projectDir) => {
      const { exitCode } = await runCommand(PreAppBuild, [
        "--extension",
        "commerce/backend-ui/2",
      ]);

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, BACKEND_UI.extConfigPath),
      ).resolves.toContain("web: web-src");
      const { actual, expected } = await filesOf(
        projectDir,
        "hooks/production/expected",
      );
      expect(actual).toEqual(expected);
    });
  });

  test("takes the extension point from EXTENSION", async () => {
    vi.stubEnv("EXTENSION", "commerce/extensibility/1");
    const description = { extensions: [BACKEND_UI, EXTENSIBILITY] };

    await withProject(
      await fixtureFiles("hooks/two-extensions/project"),
      { description },
      async (projectDir) => {
        await runCommand(PreAppBuild);

        await expect(
          readProjectFile(projectDir, EXTENSIBILITY.extConfigPath),
        ).resolves.toContain("pre-app-build:");
        await expect(
          readProjectFile(projectDir, BACKEND_UI.extConfigPath),
        ).resolves.toBeUndefined();
        await expect(
          readProjectFile(projectDir, ".env"),
        ).resolves.toBeUndefined();
      },
    );
  });

  test("exits with 1 when a check that sync can't fix fails", async () => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", "not-a-key");

    await withProject(
      {},
      { description: { after: { encryptionKey: true } } },
      async () => {
        const { exitCode, stderr } = await runCommand(PreAppBuild, [
          "--extension",
          "commerce/extensibility/1",
        ]);

        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY is invalid.",
        );
      },
    );
  });

  test("copies the workspace's OAuth Server-to-Server credential to the legacy variables for commerce/extensibility/1", async () => {
    await withProject(
      await fixtureFiles("hooks/s2s/project"),
      { description: { extensions: [EXTENSIBILITY] } },
      async (projectDir) => {
        vi.stubEnv("AIO_IMS_CONTEXTS_S2S_CLIENT__ID", "client-1");
        vi.stubEnv("AIO_IMS_CONTEXTS_S2S_IMS__ORG__ID", "org-1@AdobeOrg");

        const { exitCode, stdout } = await runCommand(PreAppBuild, [
          "--extension",
          "commerce/extensibility/1",
        ]);

        expect(exitCode).toBe(0);
        expect(stdout).toContain("Syncing IMS credentials...");
        const { actual, expected } = await filesOf(
          projectDir,
          "hooks/s2s/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("warns when app.commerce.config no longer needs the extension point", async () => {
    await withProject(
      {},
      { description: { extensions: [EXTENSIBILITY] } },
      async () => {
        const { exitCode, stdout } = await runCommand(PreAppBuild, [
          "--extension",
          "commerce/configuration/1",
        ]);

        expect(exitCode).toBe(0);
        expect(stdout).toContain(
          "app.commerce.config doesn't need the commerce/configuration/1 extension point anymore. Remove it from app.config.yaml.",
        );
      },
    );
  });
});

describe.each([
  { command: PreAppDev, hook: "pre-app-dev" },
  { command: PreAppRun, hook: "pre-app-run" },
])("aio commerce app hooks $hook", ({ command }) => {
  test("sets NODE_ENV=development and keeps the other variables", async () => {
    await withProject(
      await fixtureFiles("hooks/node-env/project"),
      {},
      async (projectDir) => {
        const { exitCode } = await runCommand(command, [
          "--extension",
          "commerce/backend-ui/2",
        ]);

        expect(exitCode).toBe(0);
        const { actual, expected } = await filesOf(
          projectDir,
          "hooks/node-env/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });
});

describe("aio commerce app hooks post-app-deploy", () => {
  setupCamsTest();

  const PREVIEW = "POST /v1/extensions/ext-1/upgrades/preview";
  const START = "POST /v1/extensions/ext-1/upgrades";

  async function deploy(upgradeMode?: "auto" | "manual") {
    await installLibApp(camsProjectDir, {
      config: { metadata: { ...APP_CONFIG.metadata, upgradeMode } },
    });
    return await runCommand(PostAppDeploy, [
      "--extension",
      "commerce/extensibility/1",
    ]);
  }

  function serveUpgrade(final: ReturnType<typeof run>) {
    serveAssociation();
    serve("post", "/upgrades/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    serve("post", "/upgrades", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );
    serve("post", "/upgrades/run-1/sync", () => HttpResponse.json(final));
  }

  test("starts the upgrade and follows it when metadata.upgradeMode is auto", async () => {
    serveUpgrade(
      run("run-1", "succeeded", {
        result: { appVersion: "2.0.0", snapshotId: "snapshot-1" },
      }),
    );

    const { exitCode, stdout } = await deploy("auto");

    expect(exitCode).toBe(0);
    expect(stdout).toContain("App upgrade started (run run-1).");
    expect(stdout).toContain(
      "App upgrade completed. The app is now at version 2.0.0.",
    );
  });

  test("exits with 1 when the upgrade fails", async () => {
    serveUpgrade(
      run("run-1", "failed", {
        error: {
          key: "step-failed",
          message: "A step failed.",
          path: ["installation"],
        },
      }),
    );

    const { exitCode, stderr } = await deploy("auto");

    expect(exitCode).toBe(1);
    expect(stderr).toContain("App upgrade failed (run run-1): A step failed.");
    expect(stderr).toContain(
      "Check it later with `aio commerce app upgrade status run-1`.",
    );
  });

  test("leaves the plan for the user when metadata.upgradeMode is manual", async () => {
    serveUpgrade(run("run-1", "succeeded"));

    const { exitCode, stdout } = await deploy("manual");

    expect(exitCode).toBe(0);
    expect(stdout).toContain(
      "Upgrade detected. A plan has been created but will not be executed since metadata.upgradeMode is set to manual.",
    );
    expect(camsRequests).not.toContain(START);
  });

  test.each([
    {
      message: "The app is already up to date.",
      serveCase: () => {
        serveAssociation();
        serve("post", "/upgrades/preview", () => problem("already-current"));
      },
    },
    {
      message:
        "The app is not associated with a Commerce instance. Nothing to upgrade.",
      serveCase: () => serveNoAssociation(),
    },
  ])(
    "exits with 0 and says why when there is nothing to upgrade: $message",
    async ({ message, serveCase }) => {
      serveCase();

      const { exitCode, stdout } = await deploy();

      expect(exitCode).toBe(0);
      expect(stdout).toContain(message);
    },
  );

  test("does nothing on stage when AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK is set", async () => {
    stubAioConfigEnv({ AIO_CLI_ENV: "stage" });
    vi.stubEnv("AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK", "true");

    const { exitCode, stdout } = await deploy();

    expect(exitCode).toBe(0);
    expect(stdout).toContain(
      "The post-app-deploy hook was skipped because AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK is set.",
    );
    expect(camsRequests).not.toContain(PREVIEW);
  });
});
