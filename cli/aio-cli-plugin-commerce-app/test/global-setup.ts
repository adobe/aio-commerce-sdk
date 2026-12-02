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

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { LIB_APP } from "#project/lib-app";
import { packedPackages, startRegistry } from "#test/fixtures/registry";

import type { TestProject } from "vitest/node";

declare module "vitest" {
  // biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges into vitest's own.
  export interface ProvidedContext {
    /** The `node_modules` folder with the packed lib-app and its dependencies, which the tests' projects link to. */
    installDir: string;

    /** The version of the packed lib-app. */
    libAppVersion: string;
  }
}

function npmInstall(cwd: string, env: Record<string, string>) {
  return new Promise<void>((resolve, reject) => {
    const npm = spawn("npm", ["install", "--ignore-scripts"], {
      cwd,
      env: { ...process.env, ...env },
      stdio: ["ignore", "ignore", "inherit"],
    });

    npm.once("error", reject);
    npm.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`npm install exited with ${code}.`)),
    );
  });
}

/** Installs the packed lib-app once for the whole run, with npm from a local registry. */
export default async function setup(project: TestProject) {
  const { libApp, packages } = await packedPackages();

  const dir = await mkdtemp(join(tmpdir(), "aio-commerce-lib-app-"));
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      dependencies: { [LIB_APP]: libApp.version },
      private: true,
    }),
  );

  const registry = await startRegistry(packages);

  try {
    await npmInstall(dir, registry.env);
  } catch (error) {
    await rm(dir, { force: true, recursive: true });
    throw error;
  } finally {
    await registry.close();
  }

  project.provide("installDir", join(dir, "node_modules"));
  project.provide("libAppVersion", libApp.version);

  return async () => {
    await rm(dir, { force: true, recursive: true });
  };
}
