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
import { linkPackage } from "#test/fixtures/lib-app";
import {
  expectProjectFiles,
  PASSWORD_FIELD_CONFIG,
  readProjectFile,
  withProject,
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

const EXTENSIBILITY_EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const BACKEND_UI_EXT_CONFIG = "src/commerce-backend-ui-2/ext.config.yaml";
const OBSOLETE_EXTENSION_WARNING = /^▲ .*commerce\/configuration\/1/mu;

/** An app config with an Admin UI menu, which needs commerce/backend-ui/2. */
const ADMIN_UI_CONFIG = {
  "app.commerce.config.ts": [
    'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
    "",
    "export default defineConfig({",
    "  adminUi: {",
    "    menu: {",
    '      description: "Review and approve purchase requests from Commerce Admin.",',
    '      id: "approval_dashboard",',
    '      label: "Approval Dashboard",',
    "    },",
    "  },",
    "  metadata: {",
    '    description: "An app.",',
    '    displayName: "My App",',
    '    id: "my-app",',
    '    version: "1.0.0",',
    "  },",
    "});",
    "",
  ].join("\n"),
};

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
    await withProject(ADMIN_UI_CONFIG, async (projectDir) => {
      const { exitCode } = await runCommand(PreAppBuild, [
        "--extension",
        "commerce/backend-ui/2",
      ]);

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, BACKEND_UI_EXT_CONFIG),
      ).resolves.toContain("web: web-src");
      await expectProjectFiles(projectDir, { ".env": "NODE_ENV=production\n" });
    });
  });

  test("takes the extension point from EXTENSION", async () => {
    vi.stubEnv("EXTENSION", "commerce/extensibility/1");

    await withProject(
      {
        ...ADMIN_UI_CONFIG,
        "app.config.yaml": [
          "extensions:",
          "  commerce/backend-ui/2:",
          "    $include: src/commerce-backend-ui-2/ext.config.yaml",
          "  commerce/extensibility/1:",
          "    $include: src/commerce-extensibility-1/ext.config.yaml",
          "",
        ].join("\n"),
      },
      async (projectDir) => {
        await runCommand(PreAppBuild);

        await expect(
          readProjectFile(projectDir, EXTENSIBILITY_EXT_CONFIG),
        ).resolves.toContain("pre-app-build:");
        await expect(
          readProjectFile(projectDir, BACKEND_UI_EXT_CONFIG),
        ).resolves.toBeUndefined();
        await expect(
          readProjectFile(projectDir, ".env"),
        ).resolves.toBeUndefined();
      },
    );
  });

  test("exits with 1 when a check that sync can't fix fails", async () => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", "not-a-key");

    await withProject(PASSWORD_FIELD_CONFIG, async () => {
      const { exitCode, stderr } = await runCommand(PreAppBuild, [
        "--extension",
        "commerce/extensibility/1",
      ]);

      expect(exitCode).toBe(1);
      expect(stderr).toContain("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY");
    });
  });

  test("copies the workspace's OAuth Server-to-Server credential to the legacy variables for commerce/extensibility/1", async () => {
    await withProject(
      {
        ".aio": [
          "{",
          '  "project": {',
          '    "workspace": {',
          '      "details": {',
          '        "credentials": [',
          '          { "integration_type": "oauth_server_to_server", "name": "s2s" }',
          "        ]",
          "      }",
          "    }",
          "  }",
          "}",
          "",
        ].join("\n"),
        ".env": "FOO=bar\n",
      },
      async (projectDir) => {
        vi.stubEnv("AIO_IMS_CONTEXTS_S2S_CLIENT__ID", "client-1");
        vi.stubEnv("AIO_IMS_CONTEXTS_S2S_IMS__ORG__ID", "org-1@AdobeOrg");

        const { exitCode } = await runCommand(PreAppBuild, [
          "--extension",
          "commerce/extensibility/1",
        ]);

        expect(exitCode).toBe(0);
        await expectProjectFiles(projectDir, {
          ".env": [
            "FOO=bar",
            "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=client-1",
            "AIO_COMMERCE_AUTH_IMS_ORG_ID=org-1@AdobeOrg",
            "",
          ].join("\n"),
        });
      },
    );
  });

  test("warns when app.commerce.config no longer needs the extension point", async () => {
    await withProject({}, async () => {
      const { exitCode, stdout } = await runCommand(PreAppBuild, [
        "--extension",
        "commerce/configuration/1",
      ]);

      expect(exitCode).toBe(0);
      expect(stdout).toMatch(OBSOLETE_EXTENSION_WARNING);
    });
  });
});

describe.each([
  { command: PreAppDev, hook: "pre-app-dev" },
  { command: PreAppRun, hook: "pre-app-run" },
])("aio commerce app hooks $hook", ({ command }) => {
  test("sets NODE_ENV=development and keeps the other variables", async () => {
    await withProject(
      { ".env": ["NODE_ENV=production", "FOO=bar", ""].join("\n") },
      async (projectDir) => {
        const { exitCode } = await runCommand(command, [
          "--extension",
          "commerce/backend-ui/2",
        ]);

        expect(exitCode).toBe(0);
        await expectProjectFiles(projectDir, {
          ".env": ["NODE_ENV=development", "FOO=bar", ""].join("\n"),
        });
      },
    );
  });
});

describe("aio commerce app hooks post-app-deploy", () => {
  setupCamsTest();

  const PREVIEW = "POST /v1/extensions/ext-1/upgrades/preview";
  const START = "POST /v1/extensions/ext-1/upgrades";

  async function deploy(upgradeMode?: "auto" | "manual") {
    linkPackage(camsProjectDir);
    if (upgradeMode) {
      await writeProjectFiles(camsProjectDir, {
        "app.commerce.config.ts": [
          'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
          "",
          "export default defineConfig({",
          "  metadata: {",
          '    description: "An app.",',
          '    displayName: "My App",',
          '    id: "my-app",',
          `    upgradeMode: "${upgradeMode}",`,
          '    version: "1.0.0",',
          "  },",
          "});",
          "",
        ].join("\n"),
      });
    }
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
    expect(camsRequests).toContain(START);
    expect(camsRequests).toContain(
      "POST /v1/extensions/ext-1/upgrades/run-1/sync",
    );
    expect(stdout).toContain("2.0.0");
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
    expect(stderr).toContain("A step failed.");
    expect(stderr).toContain("aio commerce app upgrade status run-1");
  });

  test("leaves the plan for the user when metadata.upgradeMode is manual", async () => {
    serveUpgrade(run("run-1", "succeeded"));

    const { exitCode } = await deploy("manual");

    expect(exitCode).toBe(0);
    expect(camsRequests).toContain(PREVIEW);
    expect(camsRequests).not.toContain(START);
  });

  test.each([
    {
      name: "the app is up to date",
      serveCase: () => {
        serveAssociation();
        serve("post", "/upgrades/preview", () => problem("already-current"));
      },
    },
    {
      name: "the workspace is not associated",
      serveCase: () => serveNoAssociation(),
    },
  ])(
    "exits with 0 without starting an upgrade when $name",
    async ({ serveCase }) => {
      serveCase();

      const { exitCode } = await deploy();

      expect(exitCode).toBe(0);
      expect(camsRequests).not.toContain(START);
    },
  );

  test("does nothing on stage when AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK is set", async () => {
    stubAioConfigEnv({ AIO_CLI_ENV: "stage" });
    vi.stubEnv("AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK", "true");

    const { exitCode, stdout } = await deploy();

    expect(exitCode).toBe(0);
    expect(stdout).toContain("AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK");
    expect(camsRequests).not.toContain(PREVIEW);
  });
});
