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
import { installPackage, linkPackage } from "#test/fixtures/lib-app";
import {
  filesOf,
  fixtureFiles,
  readFileTree,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() => true),
}));
/* oxlint-enable landmines/no-test-doubles */

const VALID_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY_FILE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}\n$/u;

async function sync(argv: string[] = []) {
  return await runCommand(Sync, argv);
}

/** Syncs a project with the files of the fixture folders and the packed lib-app. */
async function syncProject(
  folders: string[],
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof sync>>,
  ) => Promise<void> | void,
) {
  return withProject(await fixtureFiles(...folders), async (projectDir) => {
    await check(projectDir, await sync());
  });
}

/** Runs `callback` in a project of only the files of the fixture folders, with the packed lib-app linked. */
async function withJsProject(
  folders: string[],
  callback: (projectDir: string) => Promise<void>,
) {
  await withTempFiles(await fixtureFiles(...folders), async (projectDir) => {
    linkPackage(projectDir);
    await withChdir(projectDir, () => callback(projectDir));
  });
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

    test("exits with 1 when its lib-app has no ./project entry point", async () => {
      await withTempFiles(
        await fixtureFiles("projects/app"),
        async (projectDir) => {
          installPackage(
            projectDir,
            "aio-commerce-lib-app-2.2.0",
            "@adobe/aio-commerce-lib-app",
          );
          const { exitCode, stderr } = await withChdir(projectDir, () =>
            sync(),
          );

          expect(exitCode).toBe(1);
          expect(stderr).toContain(
            "The project's @adobe/aio-commerce-lib-app 2.2.0 is too old for this command.",
          );
          expect(stderr).toContain(
            "Update @adobe/aio-commerce-lib-app to 2.3.0 or later",
          );
        },
      );
    });

    test("exits with 1 and shows the issues when the app config is invalid", async () => {
      await syncProject(
        ["sync/invalid-config/project"],
        (_projectDir, { exitCode, stderr }) => {
          expect(exitCode).toBe(1);
          expect(stderr).toContain("Invalid commerce app config");
          expect(stderr).toContain("metadata.id");
        },
      );
    });
  });

  test("writes what the project's lib-app describes", async () => {
    await syncProject(["projects/npm"], async (projectDir, { exitCode }) => {
      expect(exitCode).toBe(0);
      const { actual, expected } = await filesOf(
        projectDir,
        "sync/app/expected",
      );
      expect(actual).toEqual(expected);
      expect(Object.keys(await readFileTree(projectDir))).toEqual([
        "app.commerce.config.ts",
        "app.config.yaml",
        "install.yaml",
        "package-lock.json",
        "package.json",
        "src/commerce-extensibility-1/.generated/actions/app-management/app-config.js",
        "src/commerce-extensibility-1/.generated/actions/app-management/association.js",
        "src/commerce-extensibility-1/.generated/actions/app-management/installation.js",
        "src/commerce-extensibility-1/.generated/app.commerce.config.js",
        "src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
        "src/commerce-extensibility-1/ext.config.yaml",
        "tsconfig.json",
        "webpack-config.cjs",
      ]);
    });
  });

  test("changes nothing when run again", async () => {
    await withProject({}, async (projectDir) => {
      await sync();
      const before = await readFileTree(projectDir);

      const { stdout } = await sync();

      expect(stdout).toContain(
        "The project's files already match app.commerce.config.",
      );
      await expect(readFileTree(projectDir)).resolves.toEqual(before);
    });
  });

  test("exits with 1 and changes nothing when app.config.yaml declares a needed extension point inline", async () => {
    await syncProject(
      ["sync/app-config-inline/project"],
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          "app.config.yaml must include src/commerce-extensibility-1/ext.config.yaml for commerce/extensibility/1, and nothing else.",
        );
        await expect(readFileTree(projectDir)).resolves.toEqual(
          await fixtureFiles("projects/app", "sync/app-config-inline/project"),
        );
      },
    );
  });

  test("prints the rule when the webpack config doesn't export an object literal", async () => {
    await syncProject(
      ["sync-typescript/function/project"],
      (_projectDir, { exitCode, stdout }) => {
        expect(exitCode).toBe(0);
        expect(stdout).toContain(
          "webpack-config.cjs doesn't export an object literal, so sync can't add the rule that compiles TypeScript actions.",
        );
        expect(stdout).toContain('loader: "ts-loader"');
      },
    );
  });

  test("installs with the project's package manager only when a needed package is missing", async () => {
    await withJsProject(
      ["projects/pnpm", "sync/install/project"],
      async (projectDir) => {
        await sync();
        expect(vi.mocked(runPackageManagerProcess).mock.calls).toEqual([
          ["pnpm", ["i"], realpathSync(projectDir)],
        ]);

        linkPackage(projectDir, "@adobe/aio-commerce-lib-config");
        vi.mocked(runPackageManagerProcess).mockClear();
        await sync();

        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });

  test("exits with 1 when the install fails", async () => {
    // oxlint-disable-next-line landmines/no-test-doubles -- process boundary, see tests.md
    vi.mocked(runPackageManagerProcess).mockReturnValueOnce(false);

    await withJsProject(
      ["projects/npm", "sync/install/project"],
      async (projectDir) => {
        const { exitCode, stderr } = await sync();

        expect(exitCode).toBe(1);
        expect(stderr).toContain("`npm i` failed.");
        expect(stderr).toContain(
          `Run \`npm i\` in ${realpathSync(projectDir)} to see why.`,
        );
      },
    );
  });

  test("bundles a TypeScript app config with named exports into an ES module", async () => {
    await syncProject(
      ["sync/typescript-config/project"],
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        const bundle = await readProjectFile(
          projectDir,
          "src/commerce-extensibility-1/.generated/app.commerce.config.js",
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
    await syncProject(["sync/password-field/project"], async (projectDir) => {
      await expect(readProjectFile(projectDir, ".env")).resolves.toMatch(
        NEW_KEY_FILE,
      );
    });
  });

  test.each([
    { env: VALID_KEY, exitCode: 0 },
    { env: "not-a-key", exitCode: 1 },
  ])("checks an existing encryption key ($env)", async ({ env, exitCode }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);

    await syncProject(
      ["sync/password-field/project"],
      async (projectDir, result) => {
        expect(result.exitCode).toBe(exitCode);
        await expect(
          readProjectFile(projectDir, ".env"),
        ).resolves.toBeUndefined();
      },
    );
  });
});
