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
import { mkdir, writeFile } from "node:fs/promises";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Init from "#commands/commerce/app/init";
import { runPackageManagerProcess } from "#project/package-manager-process";
import { installLibApp } from "#test/fixtures/lib-app";
import { readProjectFile } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace: adding packages installs the fake lib-app.
vi.mock("#project/package-manager-process", () => ({
  runPackageManagerProcess: vi.fn(),
}));

const DESCRIPTION = {
  files: {
    generated: { "generated.js": "export {};\n" },
    obsolete: [],
    scaffolds: [],
  },
};

const FLAGS = ["--name", "My App", "--format", "ts", "--domain", "webhooks"];

function initIn(
  files: Record<string, string>,
  argv: string[],
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof runCommand>>,
  ) => Promise<void> | void,
) {
  return withTempFiles(files, async (projectDir) => {
    const result = await withChdir(projectDir, () => runCommand(Init, argv));
    await check(projectDir, result);
  });
}

describe("aio commerce app init", () => {
  beforeEach(() => {
    vi.stubEnv("DEBUG", undefined);
    vi.mocked(runPackageManagerProcess).mockReset();
    vi.mocked(runPackageManagerProcess).mockImplementation(
      (_command, args, cwd) => {
        if (args[0] !== "i" || args.length > 1) {
          installLibApp(cwd, { description: DESCRIPTION });
        }
        return true;
      },
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("sets up an empty folder from flags", async () => {
    await initIn(
      { "package-lock.json": "{}" },
      FLAGS,
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        expect(vi.mocked(runPackageManagerProcess).mock.calls[0]).toEqual([
          "npm",
          [
            "i",
            "@adobe/aio-commerce-sdk",
            "@adobe/aio-commerce-lib-app@^2.3.0",
          ],
          realpathSync(projectDir),
        ]);
        expect(
          await readProjectFile(projectDir, "app.commerce.config.ts"),
        ).toBe(
          [
            'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
            "",
            "export default defineConfig({",
            "  metadata: {",
            "    description:",
            '      "A custom Adobe Commerce application. Fill description for your app.",',
            '    displayName: "My App",',
            '    id: "my-app",',
            '    version: "1.0.0",',
            "  },",
            "  webhooks: [",
            "    {",
            '      label: "Webhook",',
            "      webhook: {",
            '        method: "plugin.method",',
            "      },",
            "    },",
            "  ],",
            "});",
            "",
          ].join("\n"),
        );
        expect(
          JSON.parse((await readProjectFile(projectDir, "package.json")) ?? ""),
        ).toEqual({
          description: "An app.",
          name: "my-app",
          private: true,
          version: "1.0.0",
        });
        expect(await readProjectFile(projectDir, ".env")).toBe(
          "AIO_FAIL_ON_HOOK_ERROR=pre-app-build\nAIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build\n",
        );
        expect(await readProjectFile(projectDir, "generated.js")).toBe(
          "export {};\n",
        );
      },
    );
  });

  test("writes a CommonJS config with require in an ES module package", async () => {
    await initIn(
      { "package.json": '{ "type": "module" }\n', "package-lock.json": "{}" },
      ["--name", "My App", "--format", "cjs", "--domain", "webhooks"],
      async (projectDir) => {
        expect(
          await readProjectFile(projectDir, "app.commerce.config.cjs"),
        ).toContain(
          'const { defineConfig } = require("@adobe/aio-commerce-lib-app/config");\n\nmodule.exports = defineConfig({',
        );
      },
    );
  });

  test("keeps an existing app config and doesn't install over a snapshot of lib-app", async () => {
    await withTempFiles(
      { "app.commerce.config.js": "// mine\n", "package.json": "{}\n" },
      async (projectDir) => {
        installLibApp(projectDir, {
          description: DESCRIPTION,
          version: "2.3.0-beta-20261201120000",
        });
        await mkdir(`${projectDir}/node_modules/@adobe/aio-commerce-sdk`, {
          recursive: true,
        });
        await writeFile(
          `${projectDir}/node_modules/@adobe/aio-commerce-sdk/package.json`,
          '{"version":"1.0.0"}',
        );

        const { exitCode, stdout } = await withChdir(projectDir, () =>
          runCommand(Init),
        );

        expect(exitCode).toBe(0);
        expect(stdout).toContain(
          "app.commerce.config found and is valid. Continuing...",
        );
        expect(
          await readProjectFile(projectDir, "app.commerce.config.js"),
        ).toBe("// mine\n");
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });

  test("exits with 2 when an answer is missing and there is no terminal", async () => {
    await initIn(
      { "package-lock.json": "{}" },
      ["--format", "ts", "--domain", "webhooks"],
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(2);
        expect(stderr).toContain(
          "there is no terminal to ask for the app's name.",
        );
        expect(stderr).toContain("Pass --name.");
        expect(
          await readProjectFile(projectDir, "package.json"),
        ).toBeUndefined();
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
        expect(
          await readProjectFile(projectDir, "app.commerce.config.ts"),
        ).toBeUndefined();
      },
    );
  });

  test("exits with 2 when a feature is not one the project's lib-app offers", async () => {
    await initIn(
      { "package-lock.json": "{}" },
      ["--name", "A", "--format", "ts", "--domain", "unknown"],
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(2);
        expect(stderr).toContain(
          "The project's @adobe/aio-commerce-lib-app has no unknown feature.",
        );
        expect(stderr).toContain("Use one of: eventing.commerce, webhooks.");
      },
    );
  });
});
