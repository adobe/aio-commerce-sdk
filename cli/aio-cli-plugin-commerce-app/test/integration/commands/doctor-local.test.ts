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

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Doctor from "#commands/commerce/app/doctor";
import Sync from "#commands/commerce/app/sync";
import { fixtureFiles, withProject } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type { runPackageManagerProcess } from "#project/package-manager-process";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() => true),
}));
/* oxlint-enable landmines/no-test-doubles */

type Check = {
  message: string;
  name: string;
  remediation?: string;
  status: string;
};

async function doctorLocal() {
  const result = await runCommand(Doctor, ["--local", "--json"]);
  const { checks } = JSON.parse(result.stdout) as { checks: Check[] };
  return { checks, exitCode: result.exitCode };
}

function check(checks: Check[], name: string) {
  return checks.find((item) => item.name === name);
}

describe("aio commerce app doctor --local", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("fails the drift check with the files sync would change, and passes it after a sync whatever the JSON formatting", async () => {
    await withProject(
      await fixtureFiles("projects/npm"),
      async (projectDir) => {
        const before = await doctorLocal();
        expect(before.exitCode).toBe(1);
        expect(check(before.checks, "drift")).toMatchObject({
          message: expect.stringContaining(
            "- src/commerce-extensibility-1/ext.config.yaml",
          ),
          remediation: "Run `aio commerce app sync`.",
          status: "fail",
        });

        await runCommand(Sync);
        const manifest = join(
          projectDir,
          "src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
        );
        await writeFile(
          manifest,
          JSON.stringify(JSON.parse(await readFile(manifest, "utf8"))),
        );
        const after = await doctorLocal();

        expect(after.exitCode).toBe(0);
        expect(
          after.checks.map(({ name, status }) => `${name}: ${status}`),
        ).toEqual([
          "drift: pass",
          "action-references: pass",
          "encryption-key: pass",
          "webpack: pass",
        ]);
      },
    );
  });

  test("fails when a config field is a password and the encryption key is missing", async () => {
    await withProject(
      await fixtureFiles("sync/password-field/project"),
      async () => {
        const { checks } = await doctorLocal();

        expect(check(checks, "encryption-key")).toMatchObject({
          remediation:
            "Run `aio commerce app config encryption setup` to generate one.",
          status: "fail",
        });
      },
    );
  });

  test("warns when sync can't check the webpack config for TypeScript actions", async () => {
    await withProject(
      await fixtureFiles("sync-typescript/function/project"),
      async () => {
        const { checks } = await doctorLocal();

        expect(check(checks, "webpack")?.status).toBe("warn");
        expect(check(checks, "webpack")?.remediation).toContain(
          'loader: "ts-loader"',
        );
      },
    );
  });

  test("fails the lib-app check and skips the others when the project has no lib-app", async () => {
    await withTempFiles(
      await fixtureFiles("projects/app"),
      async (projectDir) => {
        const { checks, exitCode } = await withChdir(projectDir, () =>
          doctorLocal(),
        );

        expect(exitCode).toBe(1);
        expect(checks.map(({ name, status }) => `${name}: ${status}`)).toEqual([
          "lib-app: fail",
          "drift: skip",
          "action-references: skip",
          "encryption-key: skip",
          "webpack: skip",
        ]);
      },
    );
  });
});
