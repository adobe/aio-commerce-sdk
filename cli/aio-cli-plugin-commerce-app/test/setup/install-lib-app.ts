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

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { getPackageInfo } from "local-pkg";

import { LIB_APP, MINIMUM_LIB_APP_VERSION } from "#lib/project";
import { packedPackages, startRegistry } from "#test/fixtures/npm-registry";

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

/**
 * Installs the packed lib-app, at the version of the repository's lib-app, once for the whole run,
 * with npm from a local registry.
 *
 * @throws An {@link Error} If `.local-testing/` has no tarball of that version.
 */
export default async function setup(project: TestProject) {
  const packages = await packedPackages();
  const version = (await getPackageInfo(LIB_APP))?.version;
  const libApp = packages.find(
    ({ manifest }) => manifest.name === LIB_APP && manifest.version === version,
  );

  if (!libApp) {
    throw new Error(
      `.local-testing/ has no ${LIB_APP} ${version} tarball. Run \`pnpm turbo run build pack\` at the repository root.`,
    );
  }

  const dir = await mkdtemp(join(tmpdir(), "aio-commerce-lib-app-"));
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      dependencies: { [LIB_APP]: libApp.manifest.version },
      private: true,
    }),
  );

  const registry = await startRegistry(packages);

  try {
    await promisify(execFile)("npm", ["install", "--ignore-scripts"], {
      cwd: dir,
      env: { ...process.env, ...registry.env },
      shell: process.platform === "win32",
      timeout: 300_000,
    });
  } catch (error) {
    await rm(dir, { force: true, recursive: true });
    throw error;
  } finally {
    await registry.close();
  }

  // TODO: Remove once @adobe/aio-commerce-lib-app 3.0.0 is released. Until then the repository's
  // lib-app, which its changesets release as 3.0.0, still has the version of the last release.
  const nextVersion = `${MINIMUM_LIB_APP_VERSION}-0`;
  const manifestPath = join(dir, "node_modules", LIB_APP, "package.json");
  const installed = JSON.parse(await readFile(manifestPath, "utf8"));
  await writeFile(
    manifestPath,
    JSON.stringify({ ...installed, version: nextVersion }),
  );

  project.provide("installDir", join(dir, "node_modules"));
  project.provide("libAppVersion", nextVersion);

  return async () => {
    await rm(dir, { force: true, recursive: true });
  };
}
