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
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import EncryptionDoctor from "#commands/commerce/app/config/encryption/doctor";
import { linkPackage } from "#test/fixtures/lib-app";
import { APP_PROJECT } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

const STACK_FRAME = /^\s+at /mu;

describe("aio commerce app config encryption doctor", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("exits with 0 for a valid key", async () => {
    await withTempFiles(
      {
        ...APP_PROJECT,
        ".env":
          "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\n",
      },
      async (projectDir) => {
        linkPackage(projectDir);
        const result = await withChdir(projectDir, () =>
          runCommand(EncryptionDoctor),
        );

        expect(result).toMatchObject({ exitCode: 0, stderr: "" });
      },
    );
  });

  test.each<{
    case: string;
    files: Record<string, string>;
    namesEnvFile: boolean;
    stderr: string[];
  }>([
    {
      case: "the key is not set",
      files: { ".env": "FOO=bar\n" },
      namesEnvFile: true,
      stderr: [
        "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
        "aio commerce app config encryption setup",
      ],
    },
    {
      case: "the key is not 64 hex characters",
      files: { ".env": "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=abc123\n" },
      namesEnvFile: false,
      stderr: [
        "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
        "aio commerce app config encryption setup",
      ],
    },
    {
      case: "the .env file can't be read",
      files: { ".env/.keep": "" },
      namesEnvFile: true,
      stderr: ["EISDIR"],
    },
  ])("exits with 1 when $case", async ({ files, namesEnvFile, stderr }) => {
    await withTempFiles({ ...APP_PROJECT, ...files }, async (projectDir) => {
      linkPackage(projectDir);
      const result = await withChdir(projectDir, () =>
        runCommand(EncryptionDoctor),
      );

      expect(result.exitCode).toBe(1);
      expect(result.stdout).toBe("");
      for (const line of stderr) {
        expect(result.stderr).toContain(line);
      }
      expect(
        result.stderr.includes(join(realpathSync(projectDir), ".env")),
      ).toBe(namesEnvFile);
      expect(result.stderr).not.toMatch(STACK_FRAME);
    });
  });
});
