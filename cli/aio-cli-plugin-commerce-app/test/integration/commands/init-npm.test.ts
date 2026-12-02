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

import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import Init from "#commands/commerce/app/init";
import { serveCatalog, serveRepository } from "#test/fixtures/github";
import { filesOf, fixtureFiles, readProjectFile } from "#test/fixtures/project";
import { packedPackages, startRegistry } from "#test/fixtures/registry";
import { runCommand } from "#test/fixtures/run-command";

import type { Registry } from "#test/fixtures/registry";

/** Packages the project resolves from its own `node_modules` after the command. */
function installed(projectDir: string, names: string[]) {
  return names.filter((name) =>
    existsSync(join(projectDir, "node_modules", name, "package.json")),
  );
}

async function readPackageJson(projectDir: string) {
  return JSON.parse((await readProjectFile(projectDir, "package.json")) ?? "");
}

const github = setupServer();
let registry: Registry;

// npm installs from a local registry that serves the packed packages of this repository, and
// fetches the rest from registry.npmjs.org, which takes tens of seconds.
// oxlint-disable-next-line landmines/no-flake-masking -- real npm installs take tens of seconds, more on a busy CI runner.
describe("aio commerce app init with npm", { timeout: 180_000 }, () => {
  beforeAll(async () => {
    github.listen({ onUnhandledFrame: "error" });
    registry = await startRegistry((await packedPackages()).packages);
  });

  beforeEach(() => {
    vi.stubEnv("DEBUG", undefined);
    for (const [name, value] of Object.entries(registry.env)) {
      vi.stubEnv(name, value);
    }
  });

  afterEach(() => {
    github.resetHandlers();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    github.close();
    await registry.close();
  });

  test("adds lib-app and the SDK to an empty folder, then the packages sync declares for TypeScript actions", async () => {
    await withTempFiles(
      await fixtureFiles("projects/npm"),
      async (projectDir) => {
        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(Init, [
            "--name",
            "My App",
            "--format",
            "ts",
            "--domain",
            "webhooks",
          ]),
        );

        expect(exitCode).toBe(0);
        const { actual, expected } = await filesOf(
          projectDir,
          "init/from-flags/expected",
        );
        expect(actual).toEqual(expected);
        await expect(readPackageJson(projectDir)).resolves.toMatchObject({
          dependencies: {
            "@adobe/aio-commerce-lib-app": "^2.3.0",
            "@adobe/aio-commerce-sdk": expect.any(String),
          },
          devDependencies: { "ts-loader": "^9.6.2" },
        });
        const packages = [
          "@adobe/aio-commerce-lib-app",
          "@adobe/aio-commerce-sdk",
          "ts-loader",
          "typescript",
          "webpack",
        ];
        expect(installed(projectDir, packages)).toEqual(packages);
      },
    );
  });

  test("installs a template's dependencies with the package manager of its lock file", async () => {
    github.use(
      await serveCatalog(),
      await serveRepository("adobe/commerce-checkout-starter-kit"),
    );

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "remote-only", "--name", "My App"]),
      );

      expect(exitCode).toBe(0);
      const packages = [
        "@adobe/aio-commerce-lib-app",
        "@adobe/aio-commerce-sdk",
      ];
      expect(installed(projectDir, packages)).toEqual(packages);
      await expect(
        readProjectFile(projectDir, "package-lock.json"),
      ).resolves.toContain('"node_modules/@adobe/aio-commerce-lib-app"');
    });
  });
});
