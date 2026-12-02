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

import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import EncryptionDoctor from "#commands/commerce/app/config/encryption/doctor";
import { FailingJsonCommand } from "#test/fixtures/failing-json-command";
import { installLibApp } from "#test/fixtures/lib-app";
import { fixtureFiles } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

const VALID_KEY = "0123456789abcdef".repeat(4);

describe("BaseCommand", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", VALID_KEY);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("exits with 2 on an unknown flag", async () => {
    const result = await runCommand(EncryptionDoctor, ["--bogus"]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("Nonexistent flag: --bogus");
  });

  test.each([
    {
      document: {
        error: {
          code: "not-associated",
          hint: "Run `aio commerce app associate` first.",
          message: "The workspace is not associated with an instance.",
        },
      },
      exitCode: 1,
      fail: "command-error",
    },
    {
      document: {
        error: { code: "unexpected-error", message: "Something broke." },
      },
      exitCode: 1,
      fail: "unexpected-error",
    },
    {
      document: {
        error: {
          code: "invalid-usage",
          message: expect.stringContaining(
            "Expected --fail=bogus to be one of",
          ),
        },
      },
      exitCode: 2,
      fail: "bogus",
    },
  ])(
    "prints only the error document on stdout with --json ($fail)",
    async ({ document, exitCode, fail }) => {
      await withTempFiles(
        await fixtureFiles("projects/app"),
        async (projectDir) => {
          const result = await withChdir(projectDir, () =>
            runCommand(FailingJsonCommand, ["--json", `--fail=${fail}`]),
          );

          expect(result.exitCode).toBe(exitCode);
          expect(JSON.parse(result.stdout)).toEqual(document);
          expect(result.stderr).toBe("");
        },
      );
    },
  );

  test("exits with 1 outside an app project", async () => {
    await withTempFiles(
      await fixtureFiles("projects/no-app"),
      async (folder) => {
        const result = await withChdir(join(folder, "src"), () =>
          runCommand(FailingJsonCommand, ["--json", "--fail=command-error"]),
        );

        expect(result.exitCode).toBe(1);
        expect(JSON.parse(result.stdout).error.code).toBe("not-in-project");
      },
    );
  });

  test.each([
    { argv: ["--verbose"], debug: undefined, diagnostics: true },
    { argv: [], debug: "1", diagnostics: true },
    { argv: [], debug: undefined, diagnostics: false },
  ])(
    "writes diagnostics to stderr only with --verbose or DEBUG (argv: $argv, DEBUG: $debug)",
    async ({ argv, debug, diagnostics }) => {
      vi.stubEnv("DEBUG", debug);

      await withTempFiles(
        await fixtureFiles("projects/app"),
        async (projectDir) => {
          await installLibApp(projectDir);
          const result = await withChdir(projectDir, () =>
            runCommand(EncryptionDoctor, argv),
          );

          expect(result.exitCode).toBe(0);
          expect(result.stdout).not.toContain("DEBUG");
          expect(result.stderr.includes("DEBUG")).toBe(diagnostics);
        },
      );
    },
  );
});
