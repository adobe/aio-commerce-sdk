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

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { withChdir } from "@aio-commerce-sdk/test-utils/filesystem";
import { beforeEach, describe, expect, test, vi } from "vitest";

import EncryptionSetup from "#commands/app/config/encryption/setup/index";
import { APP_PROJECT, readFileTree, withProject } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

const NEW_KEY_LINE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY="[\da-f]{64}"$/u;
// A replaced value keeps its line and its quoting.
const REPLACED_KEY_LINE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}$/u;

describe("aio commerce app config encryption setup", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
  });

  test("writes a new key to the .env file at the project root", async () => {
    await withProject(
      { ...APP_PROJECT, "src/index.js": 'export const name = "app";\n' },
      async (projectDir) => {
        const result = await withChdir(join(projectDir, "src"), () =>
          runCommand(EncryptionSetup),
        );

        expect(result.exitCode).toBe(0);
        const lines = (await readFile(join(projectDir, ".env"), "utf8")).split(
          "\n",
        );
        expect(lines).toEqual([expect.stringMatching(NEW_KEY_LINE), ""]);
      },
    );
  });

  test("sets an empty key and keeps the other lines", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        ".env": [
          "FOO=bar",
          "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=",
          "BAZ=1",
          "",
        ].join("\n"),
      },
      async (projectDir) => {
        await runCommand(EncryptionSetup);

        const lines = (await readFile(join(projectDir, ".env"), "utf8")).split(
          "\n",
        );
        expect(lines).toEqual([
          "FOO=bar",
          expect.stringMatching(REPLACED_KEY_LINE),
          "BAZ=1",
          "",
        ]);
      },
    );
  });

  test.each([
    {
      env: undefined,
      files: {
        ...APP_PROJECT,
        ".env":
          "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\n",
      },
      where: "the .env file",
    },
    {
      env: "0123456789abcdef".repeat(4),
      files: APP_PROJECT,
      where: "the environment",
    },
  ])("changes nothing when $where sets the key", async ({ env, files }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);

    await withProject(files, async (projectDir) => {
      const result = await runCommand(EncryptionSetup);

      expect(result.exitCode).toBe(0);
      await expect(readFileTree(projectDir)).resolves.toEqual(files);
    });
  });

  test("exits with 1 and changes nothing when the key that is set is invalid", async () => {
    const files = {
      ...APP_PROJECT,
      ".env": "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=not-a-key\n",
    };

    await withProject(files, async (projectDir) => {
      const result = await runCommand(EncryptionSetup);

      expect(result.exitCode).toBe(1);
      await expect(readFileTree(projectDir)).resolves.toEqual(files);
    });
  });

  test("--dry-run says what it would write and writes nothing", async () => {
    await withProject(APP_PROJECT, async (projectDir) => {
      const result = await runCommand(EncryptionSetup, ["--dry-run"]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY");
      await expect(readFileTree(projectDir)).resolves.toEqual(APP_PROJECT);
    });
  });
});
