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

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { describe, expect, test, vi } from "vitest";

import Init from "#commands/app/init/index";
import {
  expectProjectFiles,
  NPM_LOCK,
  readFileTree,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";
import { useFakePackageManager } from "#test/setup/package-manager";

const packageManager = useFakePackageManager({ install: true });

/** A project with an app config of its own. */
const EXISTING_CONFIG = {
  "app.commerce.config.js": [
    "// mine",
    'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
    "",
    "export default defineConfig({",
    "  metadata: {",
    '    description: "An app.",',
    '    displayName: "My App",',
    '    id: "my-app",',
    '    version: "1.0.0",',
    "  },",
    "});",
    "",
  ].join("\n"),
  "package.json": "{}\n",
};

describe("aio commerce app init", () => {
  test("writes a CommonJS config with require in an ES module package", async () => {
    await withTempFiles(
      {
        ...NPM_LOCK,
        "package.json": ["{", '  "type": "module"', "}", ""].join("\n"),
      },
      async (projectDir) => {
        await withChdir(projectDir, () =>
          runCommand(Init, [
            "--yes",
            "--name",
            "My App",
            "--format",
            "cjs",
            "--domain",
            "webhooks",
          ]),
        );

        await expect(
          readProjectFile(projectDir, "app.commerce.config.cjs"),
        ).resolves.toContain(
          'const { defineConfig } = require("@adobe/aio-commerce-lib-app/config");\n\nmodule.exports = defineConfig({',
        );
      },
    );
  });

  test.each([
    {
      id: "purchase-approval",
      keys: "Purchase Approval\r",
      name: "Purchase Approval",
    },
    { id: "my-application", keys: "\r", name: "My Application" },
  ])(
    "names the app $name when the name prompt gets $keys",
    async ({ id, keys, name }) => {
      vi.stubEnv("CI", undefined);

      await withTempFiles(NPM_LOCK, async (projectDir) => {
        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(
            Init,
            [".", "--yes", "--format", "ts", "--domain", "webhooks"],
            { keys, terminal: true },
          ),
        );

        expect(exitCode).toBe(0);
        const config = await readProjectFile(
          projectDir,
          "app.commerce.config.ts",
        );
        expect(config).toContain(`"${name}"`);
        expect(config).toContain(`"${id}"`);
      });
    },
  );

  test("names the checks that don't pass after it writes a config with webhooks", async () => {
    await withTempFiles(NPM_LOCK, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--yes",
          "--name",
          "My App",
          "--format",
          "ts",
          "--domain",
          "webhooks",
        ]),
      );

      expect(exitCode).toBe(0);
      expect(stderr).toContain("action-references");
    });
  });

  test("names the variables it adds to the dot-env file", async () => {
    await withProject(EXISTING_CONFIG, async () => {
      const { stderr } = await runCommand(Init, ["--yes"]);

      expect(stderr).toContain("AIO_FAIL_ON_HOOK_ERROR");
      expect(stderr).toContain("AIO_RELOAD_CONFIG_ON_PRE_HOOKS");
    });
  });

  test("keeps an existing app config and installs nothing when lib-app and the SDK are there", async () => {
    const files = {
      ...EXISTING_CONFIG,
      "node_modules/@adobe/aio-commerce-sdk/package.json": [
        "{",
        '  "version": "1.0.0"',
        "}",
        "",
      ].join("\n"),
    };

    await withProject(files, async (projectDir) => {
      const { exitCode } = await runCommand(Init, ["--yes"]);

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "app.commerce.config.js"),
      ).resolves.toBe(EXISTING_CONFIG["app.commerce.config.js"]);
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("keeps an existing app config without a terminal when lib-app isn't installed yet", async () => {
    await withTempFiles(EXISTING_CONFIG, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, ["--yes"]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "app.commerce.config.js"),
      ).resolves.toBe(EXISTING_CONFIG["app.commerce.config.js"]);
    });
  });

  test("exits with 2 before it writes or installs anything, naming an invalid name and the missing answers in one error", async () => {
    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, ["--name", "Acme Approvals!", "--domain", "webhooks"]),
      );

      expect(exitCode).toBe(2);
      expect(stderr).toContain("--name");
      expect(stderr).toContain("--format");
      await expectProjectFiles(projectDir, { "package.json": undefined });
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("exits with 2 and changes nothing in a folder that isn't empty, without a terminal and without --yes", async () => {
    await withTempFiles(NPM_LOCK, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--name",
          "My App",
          "--format",
          "ts",
          "--domain",
          "webhooks",
        ]),
      );

      expect(exitCode).toBe(2);
      expect(stderr).toContain("--yes");
      await expectProjectFiles(projectDir, { "package.json": undefined });
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("exits with 2 and writes nothing in an empty folder inside an app project, without a terminal and without --yes", async () => {
    await withProject(EXISTING_CONFIG, async (projectDir) => {
      const { exitCode, stderr } = await runCommand(Init, [
        "apps/new",
        "--name",
        "My App",
        "--format",
        "ts",
        "--domain",
        "webhooks",
      ]);

      expect(exitCode).toBe(2);
      expect(stderr).toContain("--yes");
      await expectProjectFiles(projectDir, {
        "apps/new/package.json": undefined,
      });
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("removes the package.json it created when the install fails", async () => {
    vi.stubEnv("PACKAGE_MANAGER_EXIT_CODE", "1");

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--name",
          "My App",
          "--format",
          "ts",
          "--domain",
          "webhooks",
        ]),
      );

      expect(exitCode).toBe(1);
      await expectProjectFiles(projectDir, { "package.json": undefined });
    });
  });

  describe("--package-manager", () => {
    const SCRATCH_ARGS = [
      "--name",
      "My App",
      "--format",
      "ts",
      "--domain",
      "webhooks",
    ];

    test("installs with the package manager after reading its version", async () => {
      await withTempFiles({}, async (projectDir) => {
        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(Init, [...SCRATCH_ARGS, "--pm", "pnpm"]),
        );

        expect(exitCode).toBe(0);
        await expect(packageManager.runs()).resolves.toEqual([
          { args: ["--version"], command: "pnpm", cwd: expect.any(String) },
          {
            args: [
              "add",
              "@adobe/aio-commerce-sdk",
              "@adobe/aio-commerce-lib-app@^3.0.0",
            ],
            command: "pnpm",
            cwd: expect.any(String),
          },
          { args: ["i"], command: "pnpm", cwd: expect.any(String) },
        ]);
      });
    });

    test("keeps the package manager of the folder's lock file", async () => {
      await withTempFiles({ "yarn.lock": "" }, async (projectDir) => {
        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(Init, [...SCRATCH_ARGS, "--yes", "--pm", "pnpm"]),
        );

        expect(exitCode).toBe(0);
        const runs = await packageManager.runs();
        expect(runs.map(({ command }) => command)).toEqual(["yarn", "yarn"]);
      });
    });

    test("exits with 1 and writes nothing when the package manager isn't installed", async () => {
      vi.stubEnv("PACKAGE_MANAGER_MISSING", "bun");

      await withTempFiles({}, async (projectDir) => {
        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(Init, [...SCRATCH_ARGS, "--package-manager", "bun"]),
        );

        expect(exitCode).toBe(1);
        await expect(readFileTree(projectDir)).resolves.toEqual({});
        await expect(packageManager.runs()).resolves.toEqual([]);
      });
    });

    test("exits with 1 and writes nothing with Yarn 2 or later", async () => {
      vi.stubEnv("PACKAGE_MANAGER_VERSION", "4.5.0");

      await withTempFiles({}, async (projectDir) => {
        const { exitCode, stderr } = await withChdir(projectDir, () =>
          runCommand(Init, [...SCRATCH_ARGS, "--package-manager", "yarn"]),
        );

        expect(exitCode).toBe(1);
        expect(stderr).toContain("4.5.0");
        await expect(readFileTree(projectDir)).resolves.toEqual({});
        await expect(packageManager.runs()).resolves.toEqual([
          { args: ["--version"], command: "yarn", cwd: expect.any(String) },
        ]);
      });
    });
  });

  test("sets up a folder that isn't empty with --yes", async () => {
    await withTempFiles(NPM_LOCK, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--yes",
          "--name",
          "My App",
          "--format",
          "ts",
          "--domain",
          "webhooks",
        ]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "app.commerce.config.ts"),
      ).resolves.toContain('id: "my-app"');
    });
  });

  test("sets up the folder the path names, and creates it, without touching the project around it", async () => {
    await withTempFiles(
      { ...NPM_LOCK, "package.json": "{}\n" },
      async (projectDir) => {
        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(Init, [
            "apps/new",
            "--name",
            "My App",
            "--format",
            "ts",
            "--domain",
            "webhooks",
          ]),
        );

        expect(exitCode).toBe(0);
        await expect(
          readProjectFile(projectDir, "apps/new/app.commerce.config.ts"),
        ).resolves.toContain('id: "my-app"');
        await expectProjectFiles(projectDir, {
          "app.commerce.config.ts": undefined,
          "package.json": "{}\n",
        });
      },
    );
  });

  test("exits with 2 when a domain is not one the project's lib-app offers", async () => {
    await withTempFiles(NPM_LOCK, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--yes",
          "--name",
          "A",
          "--format",
          "ts",
          "--domain",
          "unknown",
        ]),
      );

      expect(exitCode).toBe(2);
      for (const domain of [
        "unknown",
        "businessConfig.schema",
        "eventing.commerce",
        "webhooks",
        "eventing.external",
        "installation.customInstallationSteps",
      ]) {
        expect(stderr).toContain(domain);
      }
    });
  });
});
