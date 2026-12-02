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
import { beforeEach, describe, expect, test, vi } from "vitest";

import Doctor from "#commands/commerce/app/doctor";
import Sync from "#commands/commerce/app/sync";
import { installLibAppWithoutProject } from "#test/fixtures/lib-app";
import { useFakePackageManager } from "#test/fixtures/package-manager";
import {
  APP_PROJECT,
  NPM_LOCK,
  PASSWORD_FIELD_CONFIG,
  withProject,
} from "#test/fixtures/project";
import { runCommand, runJson } from "#test/fixtures/run-command";

useFakePackageManager();

describe("aio commerce app doctor --local", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
  });

  test("fails the drift check with the files sync would change", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async () => {
      const { exitCode, json } = await runJson(Doctor, ["--local"]);

      expect(exitCode).toBe(1);
      expect(json.checks).toContainEqual(
        expect.objectContaining({
          fixable: true,
          message: expect.stringContaining(
            "src/commerce-extensibility-1/ext.config.yaml",
          ),
          name: "drift",
          status: "fail",
        }),
      );
    });
  });

  test("names the sync command once in the human output", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async () => {
      const { stdout } = await runCommand(Doctor, ["--local"]);

      expect(stdout.match(/aio commerce app sync/gu)).toHaveLength(1);
    });
  });

  test("passes every check after a sync, whatever the JSON formatting of the generated files", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      await runCommand(Sync);
      const manifest = join(
        projectDir,
        "src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
      );
      await writeFile(
        manifest,
        JSON.stringify(JSON.parse(await readFile(manifest, "utf8"))),
      );

      const { exitCode, json } = await runJson(Doctor, ["--local"]);

      expect(exitCode).toBe(0);
      expect(json.checks).toMatchObject([
        { name: "drift", status: "pass" },
        { name: "action-references", status: "pass" },
        { name: "encryption-key", status: "pass" },
        { name: "webpack", status: "pass" },
      ]);
    });
  });

  test("fails when a config field is a password and the encryption key is missing", async () => {
    await withProject(
      { ...APP_PROJECT, ...PASSWORD_FIELD_CONFIG },
      async () => {
        const { json } = await runJson(Doctor, ["--local"]);

        expect(json.checks).toContainEqual(
          expect.objectContaining({
            fixable: true,
            name: "encryption-key",
            remediation: expect.stringContaining(
              "aio commerce app config encryption setup",
            ),
            status: "fail",
          }),
        );
      },
    );
  });

  test("warns when the webpack config has no TypeScript rule that the plugin can find", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "webpack-config.cjs":
          "module.exports = (env) => ({ mode: env.mode });\n",
      },
      async () => {
        const { json } = await runJson(Doctor, ["--local"]);

        expect(json.checks).toContainEqual(
          expect.objectContaining({
            fixable: false,
            name: "webpack",
            remediation: expect.stringContaining('loader: "ts-loader"'),
            status: "warn",
          }),
        );
      },
    );
  });

  test("fails the lib-app check and skips the others when the project's lib-app has no ./project entry point", async () => {
    await withTempFiles(APP_PROJECT, async (projectDir) => {
      await installLibAppWithoutProject(projectDir);
      const { exitCode, json } = await withChdir(projectDir, () =>
        runJson(Doctor, ["--local"]),
      );

      expect(exitCode).toBe(1);
      expect(json.checks).toMatchObject([
        { name: "lib-app", status: "fail" },
        { name: "drift", status: "skip" },
        { name: "action-references", status: "skip" },
        { name: "encryption-key", status: "skip" },
        { name: "webpack", status: "skip" },
      ]);
    });
  });
});
