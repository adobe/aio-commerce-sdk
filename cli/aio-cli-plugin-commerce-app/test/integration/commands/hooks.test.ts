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
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import {
  createCamsHandler,
  createCamsProblem,
  SAMPLE_PLAN_PREVIEW,
} from "@aio-commerce-sdk/cams-client/testing";
import { instancePluginHooks } from "@aio-commerce-sdk/test-utils/cli";
import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { Command, Config, Errors } from "@oclif/core";
import { HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import postrun from "#hooks/postrun";
import prerun from "#hooks/prerun";
import { run } from "#test/fixtures/cams";
import {
  APP_PROJECT,
  expectProjectFiles,
  readProjectFile,
  withProject,
  writeProjectFiles,
} from "#test/fixtures/project";
import { settle } from "#test/fixtures/run-command";
import { isProcessRunning, withWatcher } from "#test/fixtures/watcher";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
} from "#test/setup/cams";
import { useFakePackageManager } from "#test/setup/package-manager";

import type { Hook } from "@oclif/core";

useFakePackageManager();

const EXTENSIBILITY_EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const BACKEND_UI_EXT_CONFIG = "src/commerce-backend-ui-2/ext.config.yaml";
const PLUGIN_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

let cachedConfig: Promise<Config> | undefined;

/** Loads the plugin's oclif config once with the fake instance plugin hooks. */
function getHookConfig() {
  cachedConfig ??= (async () => {
    const pjson = JSON.parse(
      await readFile(join(PLUGIN_ROOT, "package.json"), "utf8"),
    );
    const config = await Config.load({
      pjson: {
        ...pjson,
        oclif: {
          ...pjson.oclif,
          commands: undefined,
          hooks: instancePluginHooks(PLUGIN_ROOT),
        },
      },
      root: PLUGIN_ROOT,
    });

    config.bin = "aio";
    return config;
  })();

  return cachedConfig;
}

/** Creates a minimal oclif Command class carrying `id`. */
function commandClass(id: string): Command.Class {
  return class extends Command {
    public static override id = id;

    public run() {
      return Promise.resolve(this.id);
    }
  };
}

/**
 * Invokes `prerun` or `postrun` with a real oclif `Hook.Context`, capturing process stdout and
 * stderr and returning any oclif exit error thrown by the hook.
 */
async function invokeHook(
  hook: "prerun" | "postrun",
  options: { argv?: string[]; commandId?: string } = {},
) {
  const config = await getHookConfig();
  const context: Hook.Context = {
    config,
    debug: () => {
      // Silenced in tests.
    },
    error: Errors.error,
    exit: Errors.exit,
    log: () => {
      // Silenced in tests.
    },
    warn: Errors.warn,
  };

  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const stdoutSpy = vi
    .spyOn(process.stdout, "write")
    .mockImplementation((chunk) => {
      stdoutChunks.push(String(chunk));
      return true;
    });
  const stderrSpy = vi
    .spyOn(process.stderr, "write")
    .mockImplementation((chunk) => {
      stderrChunks.push(String(chunk));
      return true;
    });

  const { env } = process;
  let exitCode = 0;
  let thrown: Errors.CLIError | undefined;

  try {
    const argv = options.argv ?? [];

    if (hook === "prerun") {
      const CommandCtor = commandClass(options.commandId ?? "app:build");
      await prerun.call(context, {
        argv,
        Command: CommandCtor,
        config,
        context,
      });
    } else {
      const CommandCtor =
        options.commandId === undefined
          ? undefined
          : commandClass(options.commandId);
      await postrun.call(context, {
        argv,
        Command: CommandCtor,
        config,
        context,
      });
    }
  } catch (error) {
    if (!(error instanceof Errors.CLIError)) {
      throw error;
    }

    thrown = error;
    exitCode = error.oclif.exit ?? 1;
  } finally {
    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
    process.env = env;
  }

  return {
    error: thrown,
    exitCode,
    stderr: stripVTControlCharacters(stderrChunks.join("")),
    stdout: stripVTControlCharacters(stdoutChunks.join("")),
  };
}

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

describe("prerun hook", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
  });

  test.each(["app:build", "app:deploy"])(
    "syncs the project and sets NODE_ENV=production on %s when Admin UI has a view",
    async (commandId) => {
      await withProject(
        { ...APP_PROJECT, ...ADMIN_UI_CONFIG },
        async (projectDir) => {
          const { exitCode } = await invokeHook("prerun", { commandId });

          expect(exitCode).toBe(0);
          await expect(
            readProjectFile(projectDir, BACKEND_UI_EXT_CONFIG),
          ).resolves.toContain("web: web-src");
          await expectProjectFiles(projectDir, {
            ".env": 'NODE_ENV="production"\n',
          });
        },
      );
    },
  );

  test("restores process.cwd() when invoked from a subdirectory", async () => {
    await withProject(APP_PROJECT, async (projectDir) => {
      const subDir = join(projectDir, "src", "nested");
      await mkdir(subDir, { recursive: true });

      await withChdir(subDir, async () => {
        const before = process.cwd();
        const { exitCode } = await invokeHook("prerun", {
          commandId: "app:build",
        });

        expect(exitCode).toBe(0);
        expect(process.cwd()).toBe(before);
        expect(realpathSync(process.cwd())).toBe(realpathSync(subDir));
      });
    });
  });

  test("aborts with a non-zero oclif exit error when app.commerce.config references a missing runtime action", async () => {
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
        const { error, exitCode, stdout } = await invokeHook("prerun", {
          commandId: "app:build",
        });

        expect(exitCode).toBe(1);
        expect(error?.oclif.exit).toBe(1);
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
        const { exitCode, stderr } = await invokeHook("prerun", {
          commandId: "app:build",
        });

        expect(exitCode).toBe(0);
        expect(stderr.match(/loader: "ts-loader"/gu)).toHaveLength(1);
      },
    );
  });

  test("copies the workspace's OAuth Server-to-Server credential to the legacy variables", async () => {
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

        const { exitCode } = await invokeHook("prerun", {
          commandId: "app:build",
        });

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
          const { exitCode, stderr } = await invokeHook("prerun", {
            commandId: "app:build",
          });

          expect(exitCode).toBe(0);
          expect(stderr.includes(action)).toBe(warns);
          expect(stderr.includes("aio commerce app migrate")).toBe(migrate);
        },
      );
    },
  );

  test("skips app:deploy when --no-build is passed", async () => {
    await withProject(
      { ...APP_PROJECT, ...ADMIN_UI_CONFIG },
      async (projectDir) => {
        const { exitCode } = await invokeHook("prerun", {
          argv: ["--no-build"],
          commandId: "app:deploy",
        });

        expect(exitCode).toBe(0);
        await expectProjectFiles(projectDir, {
          ".env": undefined,
          [BACKEND_UI_EXT_CONFIG]: undefined,
        });
      },
    );
  });

  test.each(["app:dev", "app:run"])(
    "sets NODE_ENV=development and keeps other variables on %s",
    async (commandId) => {
      await withProject(
        {
          ...APP_PROJECT,
          ".env": ["NODE_ENV=production", "FOO=bar", ""].join("\n"),
        },
        async (projectDir) => {
          const { exitCode } = await invokeHook("prerun", { commandId });

          expect(exitCode).toBe(0);
          await expectProjectFiles(projectDir, {
            ".env": ["NODE_ENV=development", "FOO=bar", ""].join("\n"),
          });
        },
      );
    },
  );

  test("skips unrelated commands", async () => {
    await withProject(
      { ...APP_PROJECT, ...ADMIN_UI_CONFIG },
      async (projectDir) => {
        const { exitCode } = await invokeHook("prerun", {
          commandId: "app:logs",
        });

        expect(exitCode).toBe(0);
        await expectProjectFiles(projectDir, {
          ".env": undefined,
          [BACKEND_UI_EXT_CONFIG]: undefined,
        });
      },
    );
  });

  test("skips non-Commerce folders", async () => {
    await withTempFiles({ "package.json": "{}\n" }, async (dir) => {
      const { exitCode } = await withChdir(dir, () =>
        invokeHook("prerun", { commandId: "app:build" }),
      );

      expect(exitCode).toBe(0);
      await expectProjectFiles(dir, {
        ".env": undefined,
        "app.config.yaml": undefined,
      });
    });
  });
});

describe("postrun hook", () => {
  const cams = setupCamsTest();

  const PREVIEW = "POST /v1/extensions/ext-1/upgrades/preview";
  const START = "POST /v1/extensions/ext-1/upgrades";

  async function deploy(
    upgradeMode?: "auto" | "manual",
    options?: { argv?: string[]; commandId?: string },
  ) {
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

    return await invokeHook("postrun", {
      argv: options?.argv,
      commandId:
        options && "commandId" in options ? options.commandId : "app:deploy",
    });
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

  test("cancels the watcher when an auto upgrade finishes", async () => {
    await withWatcher(cams.projectDir, async ({ waitForLaunch }) => {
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
          async () => {
            await waitForLaunch();
            return HttpResponse.json(
              run("run-1", "succeeded", {
                result: { appVersion: "2.0.0", snapshotId: "snapshot-1" },
              }),
            );
          },
        ),
      );

      const { exitCode } = await deploy("auto");
      const { pid } = await waitForLaunch();

      expect(exitCode).toBe(0);
      await vi.waitFor(() => {
        expect(isProcessRunning(pid)).toBe(false);
      });
    });
  });

  test("aborts with a non-zero oclif exit error when the upgrade fails", async () => {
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

    const { error, exitCode, stderr } = await deploy("auto");

    expect(exitCode).toBe(1);
    expect(error?.oclif.exit).toBe(1);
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
      await withWatcher(cams.projectDir, async ({ waitForLaunch }) => {
        serveUpgrade(run("run-1", "pending"));

        const { exitCode } = await settle(deploy("auto"));
        vi.useRealTimers();
        const { args, pid } = await waitForLaunch();

        expect(exitCode).toBe(0);
        expect(args).toEqual([
          "commerce",
          "app",
          "watch",
          "upgrade",
          "run-1",
          "--workspace",
          "ws-1",
        ]);
        expect(isProcessRunning(pid)).toBe(true);
      });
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

  test.each([
    { case: "Command is undefined", commandId: undefined },
    { case: "Command is another command", commandId: "app:build" },
  ])("skips when $case", async ({ commandId }) => {
    serveAssociation();

    const { exitCode } = await deploy("auto", { commandId });

    expect(exitCode).toBe(0);
    expect(camsRequests).toEqual([]);
  });

  test("skips when both --no-actions and --no-web-assets are passed", async () => {
    serveAssociation();

    const { exitCode } = await deploy("auto", {
      argv: ["--no-actions", "--no-web-assets"],
    });

    expect(exitCode).toBe(0);
    expect(camsRequests).toEqual([]);
  });

  test("skips non-Commerce folders", async () => {
    serveAssociation();

    await withTempFiles({ "package.json": "{}\n" }, async (dir) => {
      const { exitCode } = await withChdir(dir, () =>
        invokeHook("postrun", { commandId: "app:deploy" }),
      );

      expect(exitCode).toBe(0);
      expect(camsRequests).toEqual([]);
    });
  });
});
