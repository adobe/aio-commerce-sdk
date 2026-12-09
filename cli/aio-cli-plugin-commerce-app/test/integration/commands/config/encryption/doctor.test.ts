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

import { beforeEach, describe, expect, test, vi } from "vitest";

import EncryptionDoctor from "#commands/app/config/encryption/doctor/index";
import {
  APP_PROJECT,
  PASSWORD_FIELD_CONFIG,
  withProject,
} from "#test/fixtures/project";
import { runJson } from "#test/fixtures/run-command";

const STACK_FRAME = /^\s+at /mu;
const SETUP_COMMAND = [
  "aio",
  "commerce",
  "app",
  "config",
  "encryption",
  "setup",
];

describe("aio commerce app config encryption doctor", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
  });

  test.each<{ case: string; files: Record<string, string> }>([
    {
      case: "a valid key",
      files: {
        ...PASSWORD_FIELD_CONFIG,
        ".env":
          "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\n",
      },
    },
    { case: "no key when no config field is a password", files: {} },
  ])("exits with 0 for $case", async ({ files }) => {
    await withProject({ ...APP_PROJECT, ...files }, async () => {
      const { exitCode, json } = await runJson(EncryptionDoctor);

      expect(exitCode).toBe(0);
      expect(json.checks).toEqual([
        expect.objectContaining({ name: "encryption-key", status: "passed" }),
      ]);
    });
  });

  test.each<{
    case: string;
    files: Record<string, string>;
    namesEnvFile: boolean;
    check: object;
  }>([
    {
      case: "the key is not set",
      check: { next: [expect.objectContaining({ command: SETUP_COMMAND })] },
      files: { ".env": "FOO=bar\n" },
      namesEnvFile: true,
    },
    {
      case: "the key is not 64 hex characters",
      check: { next: [expect.objectContaining({ command: SETUP_COMMAND })] },
      files: { ".env": "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=abc123\n" },
      namesEnvFile: false,
    },
    {
      case: "the .env file can't be read",
      check: { message: expect.stringContaining(".env") },
      files: { ".env/.keep": "" },
      namesEnvFile: false,
    },
  ])("exits with 1 when $case", async ({ check, files, namesEnvFile }) => {
    const project = { ...APP_PROJECT, ...PASSWORD_FIELD_CONFIG, ...files };

    await withProject(project, async (projectDir) => {
      const { exitCode, json } = await runJson(EncryptionDoctor);
      const [{ message }] = json.checks;

      expect(exitCode).toBe(1);
      expect(json.checks).toEqual([
        expect.objectContaining({
          name: "encryption-key",
          status: "failed",
          ...check,
        }),
      ]);
      expect(message.includes(join(realpathSync(projectDir), ".env"))).toBe(
        namesEnvFile,
      );
      expect(message).not.toMatch(STACK_FRAME);
    });
  });
});
