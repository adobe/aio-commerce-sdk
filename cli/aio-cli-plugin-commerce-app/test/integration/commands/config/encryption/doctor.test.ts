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

import EncryptionDoctor from "#commands/commerce/app/config/encryption/doctor";
import { installLibApp } from "#test/fixtures/lib-app";
import { runCommand } from "#test/fixtures/run-command";

const VALID_KEY = "0123456789abcdef".repeat(4);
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
        ".env": `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=${VALID_KEY}\n`,
        "app.commerce.config.ts": "",
      },
      async (projectDir) => {
        await installLibApp(projectDir);
        const result = await withChdir(projectDir, () =>
          runCommand(EncryptionDoctor),
        );

        expect(result).toMatchObject({ exitCode: 0, stderr: "" });
        expect(result.stdout).toContain(
          "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY is valid.",
        );
      },
    );
  });

  test.each<{ case: string; files: Record<string, string>; stderr: string[] }>([
    {
      case: "the key is not set",
      files: { ".env": "FOO=bar\n" },
      stderr: [
        "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY is not set in",
        "Run `aio commerce app config encryption setup` to generate one.",
      ],
    },
    {
      case: "the key is not 64 hex characters",
      files: { ".env": "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=abc123\n" },
      stderr: [
        "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY is invalid.",
        "Fix the value, or remove it and run `aio commerce app config encryption setup` to generate a new one.",
      ],
    },
    {
      case: "the .env file can't be read",
      files: { ".env/.keep": "" },
      stderr: ["EISDIR"],
    },
  ])("exits with 1 when $case", async ({ files, stderr }) => {
    await withTempFiles(
      { ...files, "app.commerce.config.ts": "" },
      async (projectDir) => {
        await installLibApp(projectDir);
        const result = await withChdir(projectDir, () =>
          runCommand(EncryptionDoctor),
        );

        expect(result.exitCode).toBe(1);
        expect(result.stdout).toBe("");
        for (const line of stderr) {
          expect(result.stderr).toContain(line);
        }
        expect(result.stderr).not.toMatch(STACK_FRAME);
      },
    );
  });
});
