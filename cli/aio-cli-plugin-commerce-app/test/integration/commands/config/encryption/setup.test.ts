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

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import EncryptionSetup from "#commands/commerce/app/config/encryption/setup";
import { installLibApp } from "#test/fixtures/lib-app";
import { fixtureFiles, readFileTree } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

const NEW_KEY_LINE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}$/u;

describe("aio commerce app config encryption setup", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("writes a new key to the .env file at the project root", async () => {
    await withTempFiles(
      await fixtureFiles("projects/app-with-src"),
      async (projectDir) => {
        await installLibApp(projectDir);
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

  test("fills in an empty key line and keeps the other lines", async () => {
    await withTempFiles(
      await fixtureFiles("projects/app", "encryption/empty-key"),
      async (projectDir) => {
        await installLibApp(projectDir);
        await withChdir(projectDir, () => runCommand(EncryptionSetup));

        const lines = (await readFile(join(projectDir, ".env"), "utf8")).split(
          "\n",
        );
        expect(lines).toEqual([
          "FOO=bar",
          expect.stringMatching(NEW_KEY_LINE),
          "BAZ=1",
          "",
        ]);
      },
    );
  });

  test.each([
    {
      env: undefined,
      folders: ["projects/app", "encryption/valid-key"],
      where: "the .env file",
    },
    {
      env: "0123456789abcdef".repeat(4),
      folders: ["projects/app"],
      where: "the environment",
    },
  ])("changes nothing when $where sets the key", async ({ env, folders }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);
    const files = await fixtureFiles(...folders);

    await withTempFiles(files, async (projectDir) => {
      await installLibApp(projectDir);
      const result = await withChdir(projectDir, () =>
        runCommand(EncryptionSetup),
      );

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain(
        "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY is already set.",
      );
      await expect(readFileTree(projectDir)).resolves.toEqual(files);
    });
  });

  test("--dry-run says what it would write and writes nothing", async () => {
    const files = await fixtureFiles("projects/app");

    await withTempFiles(files, async (projectDir) => {
      await installLibApp(projectDir);
      const result = await withChdir(projectDir, () =>
        runCommand(EncryptionSetup, ["--dry-run"]),
      );

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain(
        "Would add a new AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
      );
      await expect(readFileTree(projectDir)).resolves.toEqual(files);
    });
  });
});
