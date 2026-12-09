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
import { rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { readDotEnv, writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";
import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { beforeEach, describe, expect, inject, test, vi } from "vitest";

import Sync from "#commands/app/sync/index";
import { installOldLibApp } from "#test/fixtures/lib-app";
import {
  APP_PROJECT,
  expectProjectFiles,
  fixtureFiles,
  linkPackage,
  NPM_LOCK,
  PASSWORD_FIELD_CONFIG,
  PNPM_LOCK,
  readFileTree,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand, runJson } from "#test/fixtures/run-command";
import { useFakePackageManager } from "#test/setup/package-manager";

const packageManager = useFakePackageManager();

const VALID_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY_LINE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY="[\da-f]{64}"$/mu;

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

describe("aio commerce app sync", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
  });

  describe("loading the project's lib-app", () => {
    test("exits with 1 when the project has no lib-app", async () => {
      await withTempFiles(APP_PROJECT, async (projectDir) => {
        const { exitCode, stderr } = await withChdir(projectDir, () =>
          runCommand(Sync),
        );

        expect(exitCode).toBe(1);
        expect(stderr).toContain("@adobe/aio-commerce-lib-app@^3.0.0");
      });
    });

    test("exits with 1 when its lib-app is older than 3.0.0", async () => {
      await withTempFiles(APP_PROJECT, async (projectDir) => {
        await installOldLibApp(projectDir);
        const { exitCode, json } = await withChdir(projectDir, () =>
          runJson(Sync),
        );

        expect(exitCode).toBe(1);
        expect(json.error).toMatchObject({
          code: "lib-app-too-old",
          next: [
            expect.objectContaining({ command: "aio commerce app migrate" }),
          ],
        });
      });
    });

    test("exits with 1 and shows each issue once when the app config is invalid", async () => {
      await withProject(
        {
          ...APP_PROJECT,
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
        async () => {
          const { exitCode, stderr } = await runCommand(Sync);

          expect(exitCode).toBe(1);
          expect(stderr.match(/at metadata\.id\b/gu)).toHaveLength(1);
        },
      );
    });
  });

  test("writes what the project's lib-app describes", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      const { exitCode } = await runCommand(Sync);

      expect(exitCode).toBe(0);
      await expectProjectFiles(
        projectDir,
        await fixtureFiles("sync/app/expected"),
      );
      expect(Object.keys(await readFileTree(projectDir))).toEqual([
        // The dot-env file with the hook variables, which a test of its own covers.
        expect.any(String),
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

  test("runs a needed script with the project's new package manager in place of the old one", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      await runCommand(Sync);
      await rename(
        join(projectDir, "package-lock.json"),
        join(projectDir, "pnpm-lock.yaml"),
      );
      await writeFile(
        join(projectDir, "pnpm-lock.yaml"),
        PNPM_LOCK["pnpm-lock.yaml"],
      );
      const { exitCode } = await runCommand(Sync);

      expect(exitCode).toBe(0);
      expect(
        JSON.parse((await readProjectFile(projectDir, "package.json")) ?? "")
          .scripts.typecheck,
      ).toBe("pnpm run typecheck:actions");
    });
  });

  test("adds the hook variables and hooks the project lacks and keeps the values it sets", async () => {
    await withProject(APP_PROJECT, async (projectDir) => {
      await writeDotEnv(projectDir, {
        AIO_FAIL_ON_HOOK_ERROR: "pre-app-build,post-app-deploy",
        AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build",
        FOO: "bar",
      });

      const preview = await runJson(Sync, ["--dry-run"]);

      expect(
        preview.json.changes
          .filter(({ resource }: { resource: string }) =>
            resource.startsWith("AIO_"),
          )
          .map(
            ({ action, resource }: { action: string; resource: string }) =>
              `${action} ${resource}`,
          ),
      ).toEqual([
        "update AIO_RELOAD_CONFIG_ON_PRE_HOOKS",
        "add AIO_RELOAD_ENV_ON_PRE_HOOKS",
      ]);

      const { exitCode } = await runCommand(Sync);

      expect(exitCode).toBe(0);
      await expect(readDotEnv(projectDir)).resolves.toEqual({
        AIO_FAIL_ON_HOOK_ERROR: "pre-app-build,post-app-deploy",
        AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build,pre-app-run,pre-app-dev",
        AIO_RELOAD_ENV_ON_PRE_HOOKS: "pre-app-build,pre-app-run,pre-app-dev",
        FOO: "bar",
      });
      // The updated variable keeps its line, and the added one goes last.
      await expect(
        readProjectFile(projectDir, ".env").then((source) =>
          (source ?? "")
            .split("\n")
            .filter((line) => line !== "")
            .map((line) => line.split("=")[0]),
        ),
      ).resolves.toEqual([
        "AIO_FAIL_ON_HOOK_ERROR",
        "AIO_RELOAD_CONFIG_ON_PRE_HOOKS",
        "FOO",
        "AIO_RELOAD_ENV_ON_PRE_HOOKS",
      ]);
    });
  });

  test("returns what it changed, and changes nothing when run again", async () => {
    // The fake package manager installs what package.json declares, so the second run finds it.
    vi.stubEnv("PACKAGE_MANAGER_INSTALL_DIR", inject("installDir"));

    await withProject(APP_PROJECT, async (projectDir) => {
      const first = await runJson(Sync);

      expect(first.json).toEqual({
        changes: [
          ...[
            ".generated/app.commerce.manifest.json",
            ".generated/app.commerce.config.js",
            ".generated/actions/app-management/app-config.js",
            ".generated/actions/app-management/association.js",
            ".generated/actions/app-management/installation.js",
          ].map((path) => ({
            change: "generated",
            path: `src/commerce-extensibility-1/${path}`,
          })),
          { change: "created", path: "tsconfig.json" },
          { change: "created", path: "app.config.yaml" },
          { change: "created", path: "install.yaml" },
          {
            change: "created",
            path: "src/commerce-extensibility-1/ext.config.yaml",
          },
          { change: "created", path: "webpack-config.cjs" },
          { change: "updated", path: "package.json" },
        ],
        installed: [
          "@tsconfig/bases",
          "@types/node",
          "typescript",
          "ts-loader",
        ],
        outcome: "synced",
        variables: [
          "AIO_FAIL_ON_HOOK_ERROR",
          "AIO_RELOAD_CONFIG_ON_PRE_HOOKS",
          "AIO_RELOAD_ENV_ON_PRE_HOOKS",
        ],
      });

      const before = await readFileTree(projectDir);

      const { exitCode, json } = await runJson(Sync);

      expect(exitCode).toBe(0);
      expect(json).toEqual({
        changes: [],
        installed: [],
        outcome: "unchanged",
        variables: [],
      });
      await expect(readFileTree(projectDir)).resolves.toEqual(before);
    });
  });

  test("lists what it would change with --dry-run, and changes nothing", async () => {
    await withProject(APP_PROJECT, async (projectDir) => {
      const { exitCode, json } = await runJson(Sync, ["--dry-run"]);

      expect(exitCode).toBe(0);
      expect(json).toMatchObject({ dryRun: true });
      expect(
        json.changes.map(
          ({ action, resource }: { action: string; resource: string }) =>
            `${action} ${resource}`,
        ),
      ).toEqual([
        "regenerate src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
        "regenerate src/commerce-extensibility-1/.generated/app.commerce.config.js",
        "regenerate src/commerce-extensibility-1/.generated/actions/app-management/app-config.js",
        "regenerate src/commerce-extensibility-1/.generated/actions/app-management/association.js",
        "regenerate src/commerce-extensibility-1/.generated/actions/app-management/installation.js",
        "create tsconfig.json",
        "create app.config.yaml",
        "create install.yaml",
        "create src/commerce-extensibility-1/ext.config.yaml",
        "create webpack-config.cjs",
        "update package.json",
        "install @tsconfig/bases",
        "install @types/node",
        "install typescript",
        "install ts-loader",
        "add AIO_FAIL_ON_HOOK_ERROR",
        "add AIO_RELOAD_CONFIG_ON_PRE_HOOKS",
        "add AIO_RELOAD_ENV_ON_PRE_HOOKS",
      ]);
      await expect(readFileTree(projectDir)).resolves.toEqual(APP_PROJECT);
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("exits with 2 and invalid-input when --extension-point names an extension point the project doesn't have", async () => {
    await withProject(APP_PROJECT, async (projectDir) => {
      const { exitCode, json } = await runJson(Sync, [
        "--extension-point",
        "commerce/extensibilty/1",
      ]);

      expect(exitCode).toBe(2);
      expect(json.error).toMatchObject({
        code: "invalid-input",
        details: {
          invalid: [
            {
              allowed: ["commerce/extensibility/1"],
              input: "extension-point",
              value: "commerce/extensibilty/1",
            },
          ],
        },
      });
      await expect(readFileTree(projectDir)).resolves.toEqual(APP_PROJECT);
    });
  });

  test("exits with 1 and changes nothing when app.config.yaml declares a needed extension point inline", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    hooks:",
          "      pre-app-build: echo hi",
          "",
        ].join("\n"),
      },
      async (projectDir) => {
        const { exitCode, stderr } = await runCommand(Sync);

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

  test("installs with the project's package manager only when a needed package is missing", async () => {
    await withProject(
      { ...PNPM_LOCK, ...INSTALL_PROJECT },
      async (projectDir) => {
        await runCommand(Sync);
        await linkPackage(projectDir, "@adobe/aio-commerce-lib-config");
        await runCommand(Sync);

        await expect(packageManager.runs()).resolves.toEqual([
          { args: ["i"], command: "pnpm", cwd: realpathSync(projectDir) },
        ]);
      },
    );
  });

  test("exits with 1 when the install fails", async () => {
    vi.stubEnv("PACKAGE_MANAGER_EXIT_CODE", "1");

    await withProject(
      { ...NPM_LOCK, ...INSTALL_PROJECT },
      async (projectDir) => {
        const { exitCode, stderr } = await runCommand(Sync);

        expect(exitCode).toBe(1);
        expect(stderr).toContain("npm i");
        expect(stderr).toContain(realpathSync(projectDir));
      },
    );
  });

  test("bundles a TypeScript app config with named exports into an ES module, and removes the manifest it replaces", async () => {
    await withProject(
      {
        ...APP_PROJECT,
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
        "src/commerce-extensibility-1/.generated/app.commerce.manifest.json":
          "{}\n",
      },
      async (projectDir) => {
        const { exitCode } = await runCommand(Sync);

        expect(exitCode).toBe(0);
        const bundle = await import(
          pathToFileURL(
            join(
              projectDir,
              "src/commerce-extensibility-1/.generated/app.commerce.config.js",
            ),
          ).href
        );

        expect(bundle.id).toBe("my-app");
        expect(bundle.default.metadata.id).toBe("my-app");
        await expect(
          readProjectFile(
            projectDir,
            "src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
          ),
        ).resolves.toBeUndefined();
      },
    );
  });

  test("creates the encryption key when a config field is a password and the key is missing", async () => {
    await withProject(
      { ...APP_PROJECT, ...PASSWORD_FIELD_CONFIG },
      async (projectDir) => {
        await runCommand(Sync);

        await expect(readProjectFile(projectDir, ".env")).resolves.toMatch(
          NEW_KEY_LINE,
        );
      },
    );
  });

  test.each([
    { env: VALID_KEY, exitCode: 0 },
    { env: "not-a-key", exitCode: 1 },
  ])("checks an existing encryption key ($env)", async ({ env, exitCode }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);

    await withProject(
      { ...APP_PROJECT, ...PASSWORD_FIELD_CONFIG },
      async (projectDir) => {
        const result = await runCommand(Sync);

        expect(result.exitCode).toBe(exitCode);
        await expect(readProjectFile(projectDir, ".env")).resolves.not.toEqual(
          expect.stringContaining("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY"),
        );
      },
    );
  });
});
