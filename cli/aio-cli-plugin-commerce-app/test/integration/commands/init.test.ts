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
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Init from "#commands/commerce/app/init";
import { runPackageManagerProcess } from "#project/package-manager-process";
import { installPackage, linkPackage } from "#test/fixtures/lib-app";
import {
  expectProjectFiles,
  NPM_LOCK,
  readProjectFile,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace: adding packages links the packed lib-app.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(),
}));
/* oxlint-enable landmines/no-test-doubles */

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
    // oxlint-disable-next-line landmines/no-test-doubles -- process boundary, see tests.md
    vi.mocked(runPackageManagerProcess).mockImplementation(
      (_command, args, cwd) => {
        if (args[0] !== "i" || args.length > 1) {
          linkPackage(cwd);
        }
        return Promise.resolve(true);
      },
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("writes a CommonJS config with require in an ES module package", async () => {
    await initIn(
      {
        ...NPM_LOCK,
        "package.json": ["{", '  "type": "module"', "}", ""].join("\n"),
      },
      ["--name", "My App", "--format", "cjs", "--domain", "webhooks"],
      async (projectDir) => {
        await expect(
          readProjectFile(projectDir, "app.commerce.config.cjs"),
        ).resolves.toContain(
          'const { defineConfig } = require("@adobe/aio-commerce-lib-app/config");\n\nmodule.exports = defineConfig({',
        );
      },
    );
  });

  test("keeps an existing app config and installs nothing when lib-app and the SDK are there", async () => {
    const files = {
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

    await withTempFiles(files, async (projectDir) => {
      linkPackage(projectDir);
      installPackage(projectDir, "@adobe/aio-commerce-sdk", {
        "package.json": ["{", '  "version": "1.0.0"', "}", ""].join("\n"),
      });

      const { exitCode } = await withChdir(projectDir, () => runCommand(Init));

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "app.commerce.config.js"),
      ).resolves.toBe(files["app.commerce.config.js"]);
      expect(runPackageManagerProcess).not.toHaveBeenCalled();
    });
  });

  test("exits with 2 when an answer is missing and there is no terminal", async () => {
    await initIn(
      NPM_LOCK,
      ["--format", "ts", "--domain", "webhooks"],
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(2);
        expect(stderr).toContain("--name");
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
        await expectProjectFiles(projectDir, {
          "app.commerce.config.ts": undefined,
          "package.json": undefined,
        });
      },
    );
  });

  test("exits with 2 when a feature is not one the project's lib-app offers", async () => {
    await initIn(
      NPM_LOCK,
      ["--name", "A", "--format", "ts", "--domain", "unknown"],
      (_projectDir, { exitCode, stderr }) => {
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
      },
    );
  });
});
