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
  APP_PROJECT,
  expectProjectFiles,
  fixtureFiles,
  NPM_LOCK,
  PASSWORD_FIELD_CONFIG,
  PNPM_LOCK,
  readFileTree,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() =>
    Promise.resolve(true),
  ),
}));
/* oxlint-enable landmines/no-test-doubles */

const VALID_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY_FILE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}\n$/u;

/** An ES module project with an app config whose business config needs lib-config. */
const INSTALL_PROJECT = {
  "app.commerce.config.js": [
    'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
    "",
    "export default defineConfig({",
    "  businessConfig: {",
    '    schema: [{ default: "", label: "Name", name: "name", type: "text" }],',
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
  "package.json": ["{", '  "type": "module"', "}", ""].join("\n"),
};

async function sync(argv: string[] = []) {
  return await runCommand(Sync, argv);
}

/** Syncs a project with `files` and the packed lib-app. */
function syncProject(
  files: Record<string, string>,
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof sync>>,
  ) => Promise<void> | void,
) {
  return withProject(files, async (projectDir) => {
    await check(projectDir, await sync());
  });
}

/** Runs `callback` in a project of only `files`, with the packed lib-app linked. */
async function withJsProject(
  files: Record<string, string>,
  callback: (projectDir: string) => Promise<void>,
) {
  await withTempFiles(files, async (projectDir) => {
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
      await withTempFiles(APP_PROJECT, async (projectDir) => {
        const { exitCode, stderr } = await withChdir(projectDir, () => sync());

        expect(exitCode).toBe(1);
        expect(stderr).toContain("@adobe/aio-commerce-lib-app@^2.3.0");
      });
    });

    test("exits with 1 when its lib-app has no ./project entry point", async () => {
      await withTempFiles(APP_PROJECT, async (projectDir) => {
        installPackage(
          projectDir,
          "@adobe/aio-commerce-lib-app",
          await fixtureFiles("packages/aio-commerce-lib-app-2.2.0"),
        );
        const { exitCode, stderr } = await withChdir(projectDir, () => sync());

        expect(exitCode).toBe(1);
        expect(stderr).toContain("@adobe/aio-commerce-lib-app 2.2.0");
        expect(stderr).toContain("2.3.0");
      });
    });

    test("exits with 1 and shows the issues when the app config is invalid", async () => {
      await syncProject(
        {
          "app.commerce.config.ts": [
            'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
            "",
            "export default defineConfig({",
            "  metadata: {",
            '    description: "An app.",',
            '    displayName: "My App",',
            '    id: "My App",',
            '    version: "1.0.0",',
            "  },",
            "});",
            "",
          ].join("\n"),
        },
        (_projectDir, { exitCode, stderr }) => {
          expect(exitCode).toBe(1);
          expect(stderr).toContain("metadata.id");
        },
      );
    });
  });

  test("writes what the project's lib-app describes", async () => {
    await syncProject(NPM_LOCK, async (projectDir, { exitCode }) => {
      expect(exitCode).toBe(0);
      await expectProjectFiles(
        projectDir,
        await fixtureFiles("sync/app/expected"),
      );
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

      const { exitCode } = await sync();

      expect(exitCode).toBe(0);
      await expect(readFileTree(projectDir)).resolves.toEqual(before);
    });
  });

  test("exits with 1 and changes nothing when app.config.yaml declares a needed extension point inline", async () => {
    await syncProject(
      {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    hooks:",
          "      pre-app-build: echo hi",
          "",
        ].join("\n"),
      },
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        for (const fact of [
          "app.config.yaml",
          "src/commerce-extensibility-1/ext.config.yaml",
          "commerce/extensibility/1",
        ]) {
          expect(stderr).toContain(fact);
        }
        await expect(readFileTree(projectDir)).resolves.toEqual({
          ...APP_PROJECT,
          "app.config.yaml": [
            "extensions:",
            "  commerce/extensibility/1:",
            "    hooks:",
            "      pre-app-build: echo hi",
            "",
          ].join("\n"),
        });
      },
    );
  });

  test("prints the rule when the webpack config doesn't export an object literal", async () => {
    await syncProject(
      {
        "webpack-config.cjs":
          "module.exports = (env) => ({ mode: env.mode });\n",
      },
      (_projectDir, { exitCode, stdout }) => {
        expect(exitCode).toBe(0);
        expect(stdout).toContain("webpack-config.cjs");
        expect(stdout).toContain('loader: "ts-loader"');
      },
    );
  });

  test("installs with the project's package manager only when a needed package is missing", async () => {
    await withJsProject(
      { ...PNPM_LOCK, ...INSTALL_PROJECT },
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
    vi.mocked(runPackageManagerProcess).mockResolvedValueOnce(false);

    await withJsProject(
      { ...NPM_LOCK, ...INSTALL_PROJECT },
      async (projectDir) => {
        const { exitCode, stderr } = await sync();

        expect(exitCode).toBe(1);
        expect(stderr).toContain("npm i");
        expect(stderr).toContain(realpathSync(projectDir));
      },
    );
  });

  test("bundles a TypeScript app config with named exports into an ES module", async () => {
    await syncProject(
      {
        "app.commerce.config.ts": [
          'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
          "",
          'export const id: string = "my-app";',
          "",
          "export default defineConfig({",
          "  metadata: {",
          '    description: "An app.",',
          '    displayName: "My App",',
          "    id,",
          '    version: "1.0.0",',
          "  },",
          "});",
          "",
        ].join("\n"),
      },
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
    await syncProject(PASSWORD_FIELD_CONFIG, async (projectDir) => {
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

    await syncProject(PASSWORD_FIELD_CONFIG, async (projectDir, result) => {
      expect(result.exitCode).toBe(exitCode);
      await expect(
        readProjectFile(projectDir, ".env"),
      ).resolves.toBeUndefined();
    });
  });
});
