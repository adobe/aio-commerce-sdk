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

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import EncryptionSetup from "#commands/commerce/app/config/encryption/setup";
import { runCommand } from "#test/fixtures/run-command";

const EXISTING_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY_LINE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}$/u;

/** Reads every file of a flat directory into a name-to-contents record. */
async function readFiles(dir: string) {
  const names = await readdir(dir);
  const contents = await Promise.all(
    names.map((name) => readFile(join(dir, name), "utf8")),
  );

  return Object.fromEntries(names.map((name, i) => [name, contents[i]]));
}

describe("aio commerce app config encryption setup", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each<{ envFile: string; files: Record<string, string>; where: string }>([
    {
      envFile: ".env",
      files: { "package.json": "{}", "src/index.js": "" },
      where: "next to the nearest package.json",
    },
    {
      envFile: "src/.env",
      files: { "src/index.js": "" },
      where: "in the working directory without a package.json",
    },
  ])("writes a new key to the .env file $where", async ({ envFile, files }) => {
    await withTempFiles(files, async (tempDir) => {
      const result = await withChdir(join(tempDir, "src"), () =>
        runCommand(EncryptionSetup),
      );

      expect(result.exitCode).toBe(0);
      const lines = (await readFile(join(tempDir, envFile), "utf8")).split(
        "\n",
      );
      expect(lines).toEqual([expect.stringMatching(NEW_KEY_LINE), ""]);
    });
  });

  test("fills in an empty key line and keeps the other lines", async () => {
    await withTempFiles(
      {
        ".env": "FOO=bar\nAIO_COMMERCE_CONFIG_ENCRYPTION_KEY=\nBAZ=1\n",
        "package.json": "{}",
      },
      async (projectDir) => {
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

  test.each<{ env?: string; files: Record<string, string>; where: string }>([
    {
      files: {
        ".env": `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=${EXISTING_KEY}\n`,
        "package.json": "{}",
      },
      where: "the .env file",
    },
    {
      env: EXISTING_KEY,
      files: { "package.json": "{}" },
      where: "the environment",
    },
  ])("changes nothing when $where sets the key", async ({ env, files }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);

    await withTempFiles(files, async (projectDir) => {
      const result = await withChdir(projectDir, () =>
        runCommand(EncryptionSetup),
      );

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain(
        "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY is already set.",
      );
      expect(await readFiles(projectDir)).toEqual(files);
    });
  });

  test("--dry-run says what it would write and writes nothing", async () => {
    await withTempFiles({ "package.json": "{}" }, async (projectDir) => {
      const result = await withChdir(projectDir, () =>
        runCommand(EncryptionSetup, ["--dry-run"]),
      );

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain(
        "Would add a new AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
      );
      expect(await readFiles(projectDir)).toEqual({ "package.json": "{}" });
    });
  });
});
