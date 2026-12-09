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

import { join } from "node:path";

import {
  createCamsHandler,
  createCamsProblem,
  SAMPLE_PLAN_PREVIEW,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import PostAppDeploy from "#commands/app/hooks/post-app-deploy/index";
import PreAppBuild from "#commands/app/hooks/pre-app-build/index";
import PreAppDev from "#commands/app/hooks/pre-app-dev/index";
import PreAppRun from "#commands/app/hooks/pre-app-run/index";
import { run } from "#test/fixtures/cams";
import {
  APP_PROJECT,
  expectProjectFiles,
  FIXTURES_DIR,
  readProjectFile,
  withProject,
  writeProjectFiles,
} from "#test/fixtures/project";
import { runCommand, settle } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
} from "#test/setup/cams";
import { useFakePackageManager } from "#test/setup/package-manager";

useFakePackageManager();

const EXTENSIBILITY_EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const BACKEND_UI_EXT_CONFIG = "src/commerce-backend-ui-2/ext.config.yaml";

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
  });

  test("syncs the extension point and sets NODE_ENV=production when its Admin UI has a view", async () => {
    await withProject(
      { ...APP_PROJECT, ...ADMIN_UI_CONFIG },
      async (projectDir) => {
        const { exitCode } = await runCommand(PreAppBuild, [
          "--extension-point",
          "commerce/backend-ui/2",
        ]);

        expect(exitCode).toBe(0);
        await expect(
          readProjectFile(projectDir, BACKEND_UI_EXT_CONFIG),
        ).resolves.toContain("web: web-src");
        await expectProjectFiles(projectDir, {
          ".env": 'NODE_ENV="production"\n',
        });
      },
    );
  });

  test("takes the extension point from EXTENSION", async () => {
    vi.stubEnv("EXTENSION", "commerce/extensibility/1");

    await withProject(
      {
        ...APP_PROJECT,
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
        await expectProjectFiles(projectDir, {
          ".env": undefined,
          [BACKEND_UI_EXT_CONFIG]: undefined,
        });
      },
    );
  });

  test("exits with 1 when app.commerce.config references a runtime action that doesn't exist", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "app.commerce.config.ts": [
          'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
          "",
          "export default defineConfig({",
          "  eventing: {",
          "    commerce: [",
          "      {",
          "        events: [",
          "          {",
          '            description: "A customer logged in",',
          '            fields: [{ name: "id" }],',
          '            label: "Customer login",',
          '            name: "observer.customer_login",',
          '            runtimeActions: ["my-pkg/missing"],',
          "          },",
          "        ],",
          '        provider: { description: "Events of the app", label: "Provider" },',
          "      },",
          "    ],",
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
      },
      async () => {
        const { exitCode, stdout } = await runCommand(PreAppBuild, [
          "--extension-point",
          "commerce/extensibility/1",
        ]);

        expect(exitCode).toBe(1);
        expect(stdout).toContain(
          "eventing.commerce.0.events.0.runtimeActions.0",
        );
      },
    );
  });

  test("prints the TypeScript webpack rule once when the webpack config has none", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "webpack-config.cjs":
          "module.exports = (env) => ({ mode: env.mode });\n",
      },
      async () => {
        const { exitCode, stderr } = await runCommand(PreAppBuild, [
          "--extension-point",
          "commerce/extensibility/1",
        ]);

        expect(exitCode).toBe(0);
        expect(stderr.match(/loader: "ts-loader"/gu)).toHaveLength(1);
      },
    );
  });

  test("copies the workspace's OAuth Server-to-Server credential to the legacy variables for commerce/extensibility/1", async () => {
    await withProject(
      {
        ...APP_PROJECT,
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
          "--extension-point",
          "commerce/extensibility/1",
        ]);

        expect(exitCode).toBe(0);
        await expectProjectFiles(projectDir, {
          ".env": [
            "FOO=bar",
            'AIO_COMMERCE_AUTH_IMS_CLIENT_ID="client-1"',
            'AIO_COMMERCE_AUTH_IMS_ORG_ID="org-1@AdobeOrg"',
            "",
          ].join("\n"),
        });
      },
    );
  });

  test.each([
    {
      action: "my-pkg/checkout",
      input: "LOG_LEVEL: info",
      migrate: false,
      warns: false,
    },
    {
      action: "my-pkg/checkout",
      input:
        "AIO_COMMERCE_AUTH_IMS_CLIENT_ID: $AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
      migrate: false,
      warns: true,
    },
    {
      action: "app-management/installation",
      input:
        "AIO_COMMERCE_AUTH_IMS_CLIENT_ID: $AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
      migrate: true,
      warns: true,
    },
  ])(
    "warns about $action only when it has a legacy IMS credential input ($input)",
    async ({ action, input, migrate, warns }) => {
      const [packageName, actionName] = action.split("/");

      await withProject(
        {
          ...APP_PROJECT,
          [EXTENSIBILITY_EXT_CONFIG]: [
            "runtimeManifest:",
            "  packages:",
            `    ${packageName}:`,
            "      actions:",
            `        ${actionName}:`,
            "          function: action.js",
            "          inputs:",
            `            ${input}`,
            "",
          ].join("\n"),
        },
        async () => {
          const { exitCode, stderr } = await runCommand(PreAppBuild, [
            "--extension-point",
            "commerce/extensibility/1",
          ]);

          expect(exitCode).toBe(0);
          expect(stderr.includes(action)).toBe(warns);
          expect(stderr.includes("aio commerce app migrate")).toBe(migrate);
        },
      );
    },
  );

  test("warns when app.commerce.config no longer needs the extension point", async () => {
    await withProject(APP_PROJECT, async () => {
      const { exitCode, stderr } = await runCommand(PreAppBuild, [
        "--extension-point",
        "commerce/configuration/1",
      ]);

      expect(exitCode).toBe(0);
      expect(stderr).toContain("commerce/configuration/1");
    });
  });
});

describe.each([
  { command: PreAppDev, hook: "pre-app-dev" },
  { command: PreAppRun, hook: "pre-app-run" },
])("aio commerce app hooks $hook", ({ command }) => {
  test("sets NODE_ENV=development and keeps the other variables", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        ".env": ["NODE_ENV=production", "FOO=bar", ""].join("\n"),
      },
      async (projectDir) => {
        const { exitCode } = await runCommand(command, [
          "--extension-point",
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
  const cams = setupCamsTest();

  const PREVIEW = "POST /v1/extensions/ext-1/upgrades/preview";
  const START = "POST /v1/extensions/ext-1/upgrades";

  async function deploy(upgradeMode?: "auto" | "manual") {
    if (upgradeMode) {
      await writeProjectFiles(cams.projectDir, {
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
      "--extension-point",
      "commerce/extensibility/1",
    ]);
  }

  function serveUpgrade(final: ReturnType<typeof run>) {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/ext-1/upgrades/preview", () =>
        HttpResponse.json(SAMPLE_PLAN_PREVIEW),
      ),
      createCamsHandler("post", "/v1/extensions/ext-1/upgrades", () =>
        HttpResponse.json(run("run-1", "pending"), { status: 202 }),
      ),
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/upgrades/run-1/sync",
        () => HttpResponse.json(final),
      ),
    );
  }

  test("starts the upgrade and follows it when metadata.upgradeMode is auto", async () => {
    serveUpgrade(
      run("run-1", "succeeded", {
        result: { appVersion: "2.0.0", snapshotId: "snapshot-1" },
      }),
    );

    const { exitCode, stderr } = await deploy("auto");

    expect(exitCode).toBe(0);
    expect(camsRequests).toContain(START);
    expect(camsRequests).toContain(
      "POST /v1/extensions/ext-1/upgrades/run-1/sync",
    );
    expect(stderr).toContain("2.0.0");
  });

  test("exits with 1 when the upgrade fails", async () => {
    serveUpgrade(
      run("run-1", "failed", {
        activations: { execution: "activation-2", start: "activation-1" },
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
    expect(stderr).toContain("activation-2");
  });

  describe("when the upgrade takes longer than five minutes", () => {
    beforeEach(() => {
      vi.useFakeTimers({
        fakeNodeBuiltins: true,
        toFake: ["setTimeout", "clearTimeout"],
      });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test("leaves the run to the watcher and exits with 0", async () => {
      vi.stubEnv("CI", undefined);
      vi.stubEnv(
        "WATCHER_RECORD",
        join(cams.projectDir, "watcher-launch.json"),
      );

      serveUpgrade(run("run-1", "pending"));

      // The plugin starts the watcher with its own binary, which it reads from `process.argv`.
      const [, binary] = process.argv;
      process.argv[1] = join(FIXTURES_DIR, "watcher/record-launch.mjs");
      const { exitCode } = await settle(deploy("auto")).finally(() => {
        process.argv[1] = binary;
      });

      expect(exitCode).toBe(0);
    });
  });

  test("leaves the plan for the user when metadata.upgradeMode is manual", async () => {
    serveUpgrade(run("run-1", "succeeded"));

    const { exitCode, stderr } = await deploy("manual");

    expect(exitCode).toBe(0);
    expect(camsRequests).toContain(PREVIEW);
    expect(camsRequests).not.toContain(START);
    expect(stderr).toContain("aio commerce app upgrade preview");
    expect(stderr).toContain("aio commerce app upgrade\n");
  });

  test("exits with 0 and prints nothing when the app is up to date", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/ext-1/upgrades/preview", () =>
        createCamsProblem("already-current"),
      ),
    );

    const { exitCode, stderr } = await deploy();

    expect(exitCode).toBe(0);
    expect(stderr).toBe("");
    expect(camsRequests).not.toContain(START);
  });

  test.each([
    {
      name: "the workspace is not associated",
      next: "aio commerce app associate",
      serveCase: () => serveNoAssociation(),
    },
    {
      name: "the app is not installed",
      next: "aio commerce app install",
      serveCase: () => {
        serveAssociation();
        camsServer.use(
          createCamsHandler(
            "post",
            "/v1/extensions/ext-1/upgrades/preview",
            () => createCamsProblem("not-installed"),
          ),
        );
      },
    },
  ])(
    "exits with 0 without starting an upgrade and names $next when $name",
    async ({ next, serveCase }) => {
      serveCase();

      const { exitCode, stderr } = await deploy();

      expect(exitCode).toBe(0);
      expect(camsRequests).not.toContain(START);
      expect(stderr).toContain(next);
    },
  );

  test("does nothing on stage when AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK is set", async () => {
    vi.stubEnv("AIO_CLI_ENV", "stage");
    vi.stubEnv("AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK", "true");

    const { exitCode, stderr } = await deploy();

    expect(exitCode).toBe(0);
    expect(stderr).toContain("AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK");
    expect(camsRequests).not.toContain(PREVIEW);
  });
});
