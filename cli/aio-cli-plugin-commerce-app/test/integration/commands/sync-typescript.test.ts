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

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Sync from "#commands/commerce/app/sync";
import { filesOf, fixtureFiles, withProject } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type { runPackageManagerProcess } from "#project/package-manager-process";

// Running the package manager spawns a process, which the tests replace.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(() => true),
}));
/* oxlint-enable landmines/no-test-doubles */

const TYPESCRIPT = { description: { typeScriptActions: true } };

/**
 * Syncs a project with the files of the `project` fixture folder, and compares it with the
 * `expected` fixture folders.
 */
async function syncFixture(project: string | undefined, ...expected: string[]) {
  const files = project ? await fixtureFiles(project) : {};
  return await withProject(files, TYPESCRIPT, async (projectDir) => {
    const result = await runCommand(Sync);
    return { ...result, ...(await filesOf(projectDir, ...expected)) };
  });
}

describe("aio commerce app sync with TypeScript actions", () => {
  beforeEach(() => {
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("creates webpack-config.cjs with the TypeScript rule and declares its loader", async () => {
    const { actual, expected } = await syncFixture(
      undefined,
      "sync-typescript/new/expected",
    );

    expect(actual).toEqual(expected);
  });

  test("adds the rule to a webpack-config.js that exports an object literal", async () => {
    const { actual, expected } = await syncFixture(
      "sync-typescript/object-literal/project",
      "sync-typescript/object-literal/expected",
    );

    expect(actual).toEqual(expected);
  });

  test("leaves a webpack config with a TypeScript rule as it is", async () => {
    const { actual, expected } = await syncFixture(
      "sync-typescript/has-rule/project",
      "projects/app",
      "sync-typescript/has-rule/project",
    );

    expect(actual).toEqual(expected);
  });

  test("prints the rule when the webpack config doesn't export an object literal", async () => {
    const { actual, exitCode, expected, stdout } = await syncFixture(
      "sync-typescript/function/project",
      "sync-typescript/function/project",
    );

    expect(exitCode).toBe(0);
    expect(stdout).toContain(
      "webpack-config.cjs doesn't export an object literal, so sync can't add the rule that compiles TypeScript actions.",
    );
    expect(stdout).toContain('loader: "ts-loader"');
    expect(actual).toEqual(expected);
  });
});
