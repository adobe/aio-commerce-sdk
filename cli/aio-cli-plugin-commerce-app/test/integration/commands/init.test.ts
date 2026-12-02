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

import Init from "#commands/commerce/app/init";
import { runPackageManagerProcess } from "#project/package-manager-process";
import { installLibApp, installPackage } from "#test/fixtures/lib-app";
import {
  filesOf,
  fixtureFiles,
  readProjectFile,
  readProjectFiles,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace: adding packages installs the fake lib-app.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(),
}));
/* oxlint-enable landmines/no-test-doubles */

const DESCRIPTION = {
  files: {
    generated: { "generated.js": "export {};\n" },
    obsolete: [],
    scaffolds: [],
  },
};

const FLAGS = ["--name", "My App", "--format", "ts", "--domain", "webhooks"];

async function initIn(
  folders: string[],
  argv: string[],
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof runCommand>>,
  ) => Promise<void> | void,
) {
  return withTempFiles(await fixtureFiles(...folders), async (projectDir) => {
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
    await initIn(["projects/npm"], FLAGS, async (projectDir, { exitCode }) => {
      expect(exitCode).toBe(0);
      expect(vi.mocked(runPackageManagerProcess).mock.calls[0]).toEqual([
        "npm",
        ["i", "@adobe/aio-commerce-sdk", "@adobe/aio-commerce-lib-app@^2.3.0"],
        realpathSync(projectDir),
      ]);
      const { actual, expected } = await filesOf(
        projectDir,
        "init/from-flags/expected",
      );
      expect(actual).toEqual(expected);
    });
  });

  test("writes a CommonJS config with require in an ES module package", async () => {
    await initIn(
      ["projects/npm", "init/es-module/project"],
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

  test("keeps an existing app config and doesn't install over a snapshot of lib-app", async () => {
    const files = await fixtureFiles("init/existing-config/project");

    await withTempFiles(files, async (projectDir) => {
      installLibApp(projectDir, {
        description: DESCRIPTION,
        version: "2.3.0-beta-20261201120000",
      });
      installPackage(projectDir, "aio-commerce-sdk", "@adobe/aio-commerce-sdk");

      const { exitCode, stdout } = await withChdir(projectDir, () =>
        runCommand(Init),
      );

      expect(exitCode).toBe(0);
      expect(stdout).toContain(
        "app.commerce.config found and is valid. Continuing...",
      );
      await expect(
        readProjectFile(projectDir, "app.commerce.config.js"),
      ).resolves.toBe(files["app.commerce.config.js"]);
      expect(runPackageManagerProcess).not.toHaveBeenCalled();
    });
  });

  test("exits with 2 when an answer is missing and there is no terminal", async () => {
    await initIn(
      ["projects/npm"],
      ["--format", "ts", "--domain", "webhooks"],
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(2);
        expect(stderr).toContain(
          "there is no terminal to ask for the app's name.",
        );
        expect(stderr).toContain("Pass --name.");
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
        await expect(
          readProjectFiles(projectDir, [
            "app.commerce.config.ts",
            "package.json",
          ]),
        ).resolves.toEqual({
          "app.commerce.config.ts": undefined,
          "package.json": undefined,
        });
      },
    );
  });

  test("exits with 2 when a feature is not one the project's lib-app offers", async () => {
    await initIn(
      ["projects/npm"],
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
