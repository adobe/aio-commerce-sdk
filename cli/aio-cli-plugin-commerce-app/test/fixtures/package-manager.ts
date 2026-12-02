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

import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import { afterAll, beforeAll, beforeEach, inject, vi } from "vitest";

import { FIXTURES_DIR } from "#test/fixtures/project";

/** A command line that a package manager ran. */
export type PackageManagerRun = {
  args: string[];
  command: string;
  cwd: string;
};

/**
 * Puts the scripts that stand in for npm and pnpm (`package-manager/bin`) first on `PATH` for every
 * test of the file, so the plugin's real spawn runs them. Each test gets a record of its own, in a
 * folder that is removed after the file's tests.
 *
 * @param options.install - Whether a run installs: it links the packed lib-app into the project
 * and writes a `package.json` at the lowest version of its range for every other package the
 * project declares.
 * @returns `runs`, which reads the command lines that the package manager ran in the running test,
 * in order.
 */
export function useFakePackageManager({ install = false } = {}) {
  let recordDir = "";
  let record = "";

  beforeAll(async () => {
    recordDir = await mkdtemp(join(tmpdir(), "package-manager-"));
  });

  afterAll(async () => {
    await rm(recordDir, { force: true, recursive: true });
  });

  beforeEach(() => {
    record = join(recordDir, `${randomUUID()}.jsonl`);
    vi.stubEnv(
      "PATH",
      `${join(FIXTURES_DIR, "package-manager/bin")}${delimiter}${process.env.PATH}`,
    );
    vi.stubEnv("PACKAGE_MANAGER_RECORD", record);
    vi.stubEnv(
      "PACKAGE_MANAGER_INSTALL_DIR",
      install ? inject("installDir") : undefined,
    );
  });

  return {
    async runs(): Promise<PackageManagerRun[]> {
      // No file means no run.
      const lines = await readFile(record, "utf8").catch(() => "");

      return lines
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    },
  };
}
