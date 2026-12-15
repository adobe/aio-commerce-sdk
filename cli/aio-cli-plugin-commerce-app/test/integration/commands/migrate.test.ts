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
} from "@aio-commerce-sdk/test-utils/filesystem";
import { describe, expect, test } from "vitest";

import Migrate from "#commands/app/migrate/index";
import { installOldLibApp } from "#test/fixtures/lib-app";
import {
  APP_PROJECT,
  expectProjectFiles,
  fixtureFiles,
  NPM_LOCK,
  readFileTree,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";
import { useFakePackageManager } from "#test/setup/package-manager";

const packageManager = useFakePackageManager();

/** Reads the project's `package.json` as an object, whatever its layout. */
async function readPackageJson(projectDir: string) {
  return JSON.parse((await readProjectFile(projectDir, "package.json")) ?? "");
}

describe("aio commerce app migrate", () => {
  test.each<{
    case: string;
    expected: Record<string, string>;
    files: Record<string, string>;
  }>([
    {
      case: "an ext.config.yaml, keeping the other commands and unrelated user hooks",
      expected: {
        "src/commerce-extensibility-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: npm run build",
          "  post-app-build: echo done",
          "",
        ].join("\n"),
      },
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    $include: src/commerce-extensibility-1/ext.config.yaml",
          "",
        ].join("\n"),
        "src/commerce-extensibility-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: npm run build && npx aio-commerce-lib-app hooks pre-app-build",
          "  post-app-deploy: npx aio-commerce-lib-app hooks post-app-deploy",
          "  post-app-build: echo done",
          "",
        ].join("\n"),
      },
    },
    {
      case: "an ext.config.yaml whose hooks map becomes empty",
      expected: {
        "src/commerce-extensibility-1/ext.config.yaml": [
          "operations:",
          "  workerProcess:",
          "    - type: action",
          "      impl: app-management/installation",
          "",
        ].join("\n"),
      },
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    $include: src/commerce-extensibility-1/ext.config.yaml",
          "",
        ].join("\n"),
        "src/commerce-extensibility-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: npx aio-commerce-lib-app hooks pre-app-build",
          "  post-app-deploy: npx aio-commerce-lib-app hooks post-app-deploy",
          "operations:",
          "  workerProcess:",
          "    - type: action",
          "      impl: app-management/installation",
          "",
        ].join("\n"),
      },
    },
    {
      case: "an extension point's entry in app.config.yaml",
      expected: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/backend-ui/1: {}",
          "",
        ].join("\n"),
      },
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/backend-ui/1:",
          "    hooks:",
          "      pre-app-build: EXTENSION=backend-ui/1 npx aio-commerce-lib-app hooks pre-app-build",
          "",
        ].join("\n"),
      },
    },
  ])(
    "removes the binary's hook commands in $case (hook-commands)",
    async ({ expected, files }) => {
      await withProject({ ...APP_PROJECT, ...files }, async (projectDir) => {
        const { exitCode, stderr } = await runCommand(Migrate);

        expect(exitCode).toBe(0);
        expect(stderr).toContain("hook-commands");
        await expectProjectFiles(projectDir, expected);
      });
    },
  );

  test("removes the IMS credential and LOG_LEVEL inputs of the generated actions, and an inputs map left empty (action-inputs)", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    $include: ext.config.yaml",
          "",
        ].join("\n"),
        "ext.config.yaml": [
          "runtimeManifest:",
          "  packages:",
          "    app-management:",
          "      actions:",
          "        installation:",
          "          inputs:",
          "            AIO_COMMERCE_AUTH_IMS_CLIENT_ID: $AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
          "            LOG_LEVEL: $LOG_LEVEL",
          "        config:",
          "          inputs:",
          "            AIO_COMMERCE_AUTH_IMS_SCOPES: $AIO_COMMERCE_AUTH_IMS_SCOPES",
          "            LOG_LEVEL: debug",
          "    my-app:",
          "      actions:",
          "        hello:",
          "          inputs:",
          "            LOG_LEVEL: $LOG_LEVEL",
          "",
        ].join("\n"),
      },
      async (projectDir) => {
        const { exitCode, stderr } = await runCommand(Migrate);

        expect(exitCode).toBe(0);
        expect(stderr).toContain("action-inputs");
        await expectProjectFiles(projectDir, {
          "ext.config.yaml": [
            "runtimeManifest:",
            "  packages:",
            "    app-management:",
            "      actions:",
            "        installation: {}",
            "        config:",
            "          inputs:",
            "            LOG_LEVEL: debug",
            "    my-app:",
            "      actions:",
            "        hello:",
            "          inputs:",
            "            LOG_LEVEL: $LOG_LEVEL",
            "",
          ].join("\n"),
        });
      },
    );
  });

  test.each([
    {
      expected: { scripts: { postinstall: "husky" } },
      postinstall: "husky && aio-commerce-lib-app hooks postinstall",
    },
    {
      expected: { scripts: {} },
      postinstall: "npx aio-commerce-lib-app hooks postinstall",
    },
  ])(
    "removes the binary's command from the postinstall script $postinstall (postinstall)",
    async ({ expected, postinstall }) => {
      await withProject(
        {
          ...APP_PROJECT,
          "package.json": JSON.stringify({ scripts: { postinstall } }),
        },
        async (projectDir) => {
          const { exitCode, stderr } = await runCommand(Migrate);

          expect(exitCode).toBe(0);
          expect(stderr).toContain("postinstall");
          await expect(readPackageJson(projectDir)).resolves.toEqual(expected);
        },
      );
    },
  );

  test("replaces the binary's generate commands in the package.json scripts with sync (npm-scripts)", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "package.json": JSON.stringify({
          scripts: {
            build: "aio-commerce-lib-app generate manifest && tsc",
            generate:
              "aio-commerce-lib-app generate actions && aio-commerce-lib-app generate manifest",
            test: "vitest",
          },
        }),
      },
      async (projectDir) => {
        const { exitCode, stderr } = await runCommand(Migrate);

        expect(exitCode).toBe(0);
        expect(stderr).toContain("npm-scripts");
        await expect(readPackageJson(projectDir)).resolves.toEqual({
          scripts: {
            build: "aio commerce app sync && tsc",
            generate: "aio commerce app sync",
            test: "vitest",
          },
        });
      },
    );
  });

  test("installs lib-app when the project's lib-app is older than 3.0.0 (lib-app)", async () => {
    await withTempFiles({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      await installOldLibApp(projectDir);

      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Migrate),
      );

      expect(exitCode).toBe(0);
      expect(stderr).toContain("lib-app");
      await expect(packageManager.runs()).resolves.toEqual([
        {
          args: ["i", "@adobe/aio-commerce-lib-app@^3.0.0-0"],
          command: "npm",
          cwd: realpathSync(projectDir),
        },
      ]);
    });
  });

  test("writes nothing and installs nothing with --dry-run", async () => {
    const files = { ...(await fixtureFiles("migrate/project")), ...NPM_LOCK };

    await withTempFiles(files, async (projectDir) => {
      await installOldLibApp(projectDir);

      const { exitCode, stdout } = await withChdir(projectDir, () =>
        runCommand(Migrate, ["--dry-run"]),
      );

      expect(exitCode).toBe(0);

      for (const name of [
        "hook-commands",
        "action-inputs",
        "postinstall",
        "npm-scripts",
        "lib-app",
      ]) {
        expect(stdout).toContain(name);
      }

      await expect(readFileTree(projectDir)).resolves.toEqual(files);
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("exits with 0 and changes nothing when the project has nothing to migrate", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      const { exitCode } = await runCommand(Migrate);

      expect(exitCode).toBe(0);
      await expect(readFileTree(projectDir)).resolves.toEqual({
        ...APP_PROJECT,
        ...NPM_LOCK,
      });
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });
});
