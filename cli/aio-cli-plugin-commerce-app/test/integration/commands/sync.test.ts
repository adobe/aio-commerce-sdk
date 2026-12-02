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

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Sync from "#commands/commerce/app/sync";
import { runPackageManagerProcess } from "#project/package-manager-process";
import { installPackage } from "#test/fixtures/lib-app";
import {
  filesOf,
  fixtureFiles,
  readFileTree,
  readProjectFile,
  readProjectFiles,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type {
  ExtensionNeeds,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() => true),
}));
/* oxlint-enable landmines/no-test-doubles */

const VALID_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY_FILE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}\n$/u;
const EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const HOOK =
  "aio commerce app hooks pre-app-build --extension commerce/extensibility/1";

const EXTENSIBILITY: ExtensionNeeds = {
  extConfigPath: EXT_CONFIG,
  extensionPointId: "commerce/extensibility/1",
  hooks: { "pre-app-build": HOOK },
  obsoleteInputs: [
    {
      action: "app-management/installation",
      input: "LOG_LEVEL",
      value: "$LOG_LEVEL",
    },
    { action: "app-management/installation", input: "OLD_INPUT" },
  ],
  packages: {
    "app-management": {
      actions: {
        installation: {
          annotations: { final: true },
          defaults: { runtime: "nodejs:26" },
          function: ".generated/actions/app-management/installation.js",
          inputs: { KEY: "$KEY" },
          limits: { timeout: 600_000 },
          web: "yes",
        },
      },
      inputs: { LOG_LEVEL: "$LOG_LEVEL" },
      license: "Apache-2.0",
    },
  },
  view: [],
  workerProcess: ["app-management/installation"],
};

const BACKEND_UI: ExtensionNeeds = {
  extConfigPath: "src/commerce-backend-ui-2/ext.config.yaml",
  extensionPointId: "commerce/backend-ui/2",
  hooks: {},
  obsoleteInputs: [],
  packages: {},
  view: ["index.html"],
  web: "web-src",
  workerProcess: [],
};

async function sync(argv: string[] = []) {
  return await runCommand(Sync, argv);
}

/** Syncs a project with the files of the fixture folders against a description. */
async function syncProject(
  folders: string[],
  description: Partial<ProjectDescription>,
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof sync>>,
  ) => Promise<void> | void,
  argv: string[] = [],
) {
  return withProject(
    await fixtureFiles(...folders),
    { description },
    async (projectDir) => {
      await check(projectDir, await sync(argv));
    },
  );
}

describe("aio commerce app sync", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
    vi.mocked(runPackageManagerProcess).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("loading the project's lib-app", () => {
    test("exits with 1 when the project has no lib-app", async () => {
      await withTempFiles(
        await fixtureFiles("projects/app"),
        async (projectDir) => {
          const { exitCode, stderr } = await withChdir(projectDir, () =>
            sync(),
          );

          expect(exitCode).toBe(1);
          expect(stderr).toContain(
            "The project has no @adobe/aio-commerce-lib-app installed.",
          );
        },
      );
    });

    test.each([
      {
        case: "fails when it has no ./project entry point",
        exitCode: 1,
        options: { project: false, version: "2.2.0" },
        stderr: [
          "The project's @adobe/aio-commerce-lib-app 2.2.0 is too old for this command.",
          "Update @adobe/aio-commerce-lib-app to 2.3.0 or later",
        ],
      },
      {
        case: "fails when it is of a newer major",
        exitCode: 1,
        options: { version: "3.0.0" },
        stderr: [
          "The project's @adobe/aio-commerce-lib-app 3.0.0 is newer than this plugin supports.",
          "Update the plugin with `aio plugins update`.",
        ],
      },
      {
        case: "reads a snapshot release",
        exitCode: 0,
        options: { version: "2.3.0-beta-20261201120000" },
        stderr: [],
      },
      {
        case: "reads an earlier version that has ./project",
        exitCode: 0,
        options: { version: "2.2.0" },
        stderr: [],
      },
    ])("$case", async ({ exitCode, options, stderr }) => {
      await withProject({}, options, async () => {
        const result = await sync();

        expect(result.exitCode).toBe(exitCode);
        for (const line of stderr) {
          expect(result.stderr).toContain(line);
        }
      });
    });

    test("exits with 1 and shows the issues when the app config is invalid", async () => {
      await withProject(
        {},
        { invalidConfig: "Invalid commerce app config" },
        async () => {
          const { exitCode, stderr } = await sync();

          expect(exitCode).toBe(1);
          expect(stderr).toContain("Invalid commerce app config");
          expect(stderr).toContain("metadata.id: Invalid id");
        },
      );
    });
  });

  test("overwrites generated files, deletes obsolete ones and creates scaffolds only when missing", async () => {
    await syncProject(
      ["sync/files/project"],
      {
        files: {
          generated: { "generated.js": "export {};\n" },
          obsolete: ["obsolete.json"],
          scaffolds: [
            {
              files: { "new.js": "export const a=1\n", "user.js": "// lib\n" },
              package: { devDependencies: { "scaffold-dep": "^1.0.0" } },
            },
            {
              files: { "skipped.js": "// skipped\n" },
              package: { devDependencies: { "skipped-dep": "^1.0.0" } },
              unlessExists: ["user.js"],
            },
          ],
        },
      },
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/files/expected",
        );
        expect(actual).toEqual(expected);
        await expect(
          readProjectFiles(projectDir, ["obsolete.json", "skipped.js"]),
        ).resolves.toEqual({
          "obsolete.json": undefined,
          "skipped.js": undefined,
        });
      },
    );
  });

  test("updates an ext.config.yaml and keeps what the user added", async () => {
    await syncProject(
      ["sync/ext-config/project"],
      {
        extensions: [EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/ext-config/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("creates a missing ext.config.yaml with its default web folder and view", async () => {
    await syncProject([], { extensions: [BACKEND_UI] }, async (projectDir) => {
      const { actual, expected } = await filesOf(
        projectDir,
        "sync/new-web/expected",
      );
      expect(actual).toEqual(expected);
    });
  });

  test("keeps an existing web folder and view", async () => {
    await syncProject(
      ["sync/existing-web/project"],
      { extensions: [BACKEND_UI] },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/existing-web/project",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("exits with 1 when a hook runs a script file", async () => {
    await syncProject(
      ["sync/script-hook/project"],
      { extensions: [EXTENSIBILITY] },
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          `The pre-app-build hook in ${EXT_CONFIG} runs a script file.`,
        );
      },
    );
  });

  test("joins a hook that runs a script through a command", async () => {
    await syncProject(
      ["sync/command-hook/project"],
      { extensions: [EXTENSIBILITY] },
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        await expect(
          readProjectFile(projectDir, EXT_CONFIG),
        ).resolves.toContain(`pre-app-build: node scripts/check.js && ${HOOK}`);
      },
    );
  });

  test.each([
    { case: "declares it inline", folder: "sync/app-config-inline/project" },
    {
      case: "includes another file",
      folder: "sync/app-config-other-include/project",
    },
    {
      case: "adds settings next to the include",
      folder: "sync/app-config-include-and-settings/project",
    },
  ])(
    "exits with 1 and changes nothing when app.config.yaml $case for a needed extension point",
    async ({ folder }) => {
      await syncProject(
        [folder],
        { extensions: [EXTENSIBILITY] },
        async (projectDir, { exitCode, stderr }) => {
          expect(exitCode).toBe(1);
          expect(stderr).toContain(
            `app.config.yaml must include ${EXT_CONFIG} for commerce/extensibility/1, and nothing else.`,
          );
          const { actual, expected } = await filesOf(projectDir, folder);
          expect(actual).toEqual(expected);
        },
      );
    },
  );

  test("includes the extension points in app.config.yaml in the required order and lists them in install.yaml", async () => {
    await syncProject(
      ["sync/extension-order/project"],
      {
        extensions: [BACKEND_UI, EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/extension-order/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("removes obsolete hook commands from an extension point the project no longer needs", async () => {
    await syncProject(
      ["sync/obsolete-hooks/project"],
      { obsoleteHookCommands: ["aio-commerce-lib-app hooks"] },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/obsolete-hooks/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("removes a hooks map that has no hook left", async () => {
    await syncProject(
      ["sync/empty-hooks/project"],
      { obsoleteHookCommands: ["aio-commerce-lib-app hooks"] },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/empty-hooks/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("with --extension, updates only that extension point's ext.config.yaml and the ones it adds to app.config.yaml", async () => {
    await syncProject(
      ["sync/scoped/project"],
      { extensions: [BACKEND_UI, EXTENSIBILITY] },
      async (projectDir) => {
        await expect(readProjectFile(projectDir, EXT_CONFIG)).resolves.toBe(
          (await fixtureFiles("sync/scoped/project"))[EXT_CONFIG],
        );
        await expect(
          readProjectFile(projectDir, BACKEND_UI.extConfigPath),
        ).resolves.toContain("web: web-src");
      },
      ["--extension", "commerce/backend-ui/2"],
    );
  });

  test("updates package.json and keeps its indentation", async () => {
    await syncProject(
      ["projects/pnpm", "sync/package-json/project"],
      {
        package: {
          dependencies: { added: "^1.0.0", declared: "^1.0.0" },
          devDependencies: { "dev-added": "^3.0.0" },
          fields: [
            {
              path: ["@parcel/resolver-default", "packageExports"],
              value: true,
            },
          ],
          imports: { "#app.commerce.config": "./generated.js" },
          scripts: [
            {
              command: "tsc --noEmit",
              name: "typecheck:actions",
              partOf: "typecheck",
            },
          ],
        },
      },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/package-json/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("changes nothing when run again", async () => {
    const description: Partial<ProjectDescription> = {
      extensions: [BACKEND_UI, EXTENSIBILITY],
      files: {
        generated: { "generated.js": "export {};\n" },
        obsolete: [],
        scaffolds: [],
      },
      package: { imports: { "#a": "./a.js" } },
    };

    await withProject({}, { description }, async (projectDir) => {
      await sync();
      const before = await readFileTree(projectDir);

      const { stdout } = await sync();

      expect(stdout).toContain(
        "The project's files already match app.commerce.config.",
      );
      await expect(readFileTree(projectDir)).resolves.toEqual(before);
    });
  });

  test("installs with the project's package manager only when a needed package is missing", async () => {
    const description = {
      package: { dependencies: { missing: "^1.0.0", present: "^1.0.0" } },
    };
    await withProject(
      await fixtureFiles("projects/pnpm"),
      { description },
      async (projectDir) => {
        installPackage(projectDir, "present");
        await sync();
        expect(vi.mocked(runPackageManagerProcess).mock.calls).toEqual([
          ["pnpm", ["i"], realpathSync(projectDir)],
        ]);

        installPackage(projectDir, "missing");
        vi.mocked(runPackageManagerProcess).mockClear();
        await sync();

        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });

  test("exits with 1 when the install fails", async () => {
    // oxlint-disable-next-line landmines/no-test-doubles -- process boundary, see tests.md
    vi.mocked(runPackageManagerProcess).mockReturnValueOnce(false);

    await syncProject(
      ["projects/npm"],
      { package: { dependencies: { missing: "^1.0.0" } } },
      (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain("`npm i` failed.");
        expect(stderr).toContain(
          `Run \`npm i\` in ${realpathSync(projectDir)} to see why.`,
        );
      },
    );
  });

  test("bundles a TypeScript app config into an ES module", async () => {
    await syncProject(
      ["sync/typescript-config/project"],
      {
        after: {
          bundleAppConfig: {
            entry: "app.commerce.config.ts",
            outfile: "out/app.commerce.config.js",
          },
          encryptionKey: false,
        },
      },
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        const bundle = await readProjectFile(
          projectDir,
          "out/app.commerce.config.js",
        );
        expect(bundle).toContain(
          'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
        );
        expect(bundle).toContain('var id = "my-app";');
        expect(bundle).toContain("export {");
      },
    );
  });

  test("creates the encryption key when a config field is a password and the key is missing", async () => {
    await syncProject(
      [],
      { after: { encryptionKey: true } },
      async (projectDir) => {
        await expect(readProjectFile(projectDir, ".env")).resolves.toMatch(
          NEW_KEY_FILE,
        );
      },
    );
  });

  test.each([
    { env: VALID_KEY, exitCode: 0 },
    { env: "not-a-key", exitCode: 1 },
  ])("checks an existing encryption key ($env)", async ({ env, exitCode }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);

    await syncProject(
      [],
      { after: { encryptionKey: true } },
      async (projectDir, result) => {
        expect(result.exitCode).toBe(exitCode);
        await expect(
          readProjectFile(projectDir, ".env"),
        ).resolves.toBeUndefined();
      },
    );
  });

  test("exits with 1 when a file it edits is not valid YAML", async () => {
    await syncProject(
      ["sync/invalid-yaml/project"],
      { extensions: [EXTENSIBILITY] },
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain("app.config.yaml can't be read");
      },
    );
  });
});
