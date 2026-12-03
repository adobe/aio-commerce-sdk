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

import { existsSync, realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { BUNDLED_PACKAGE_FOLDERS } from "./constants.js";

/**
 * @typedef {Object} PackageInfo
 * @property {string} name
 * @property {string} path - With symlinks resolved.
 * @property {Record<string, string>} dependencies
 * @property {Record<string, string>} peerDependencies
 */

/**
 * Returns the real path of the package that Node resolves from `fromDir`, or `undefined` when it finds none.
 * @param {string} fromDir
 * @param {string} name
 */
export function findInstalledPackage(fromDir, name) {
  const searchPaths =
    createRequire(join(fromDir, "package.json")).resolve.paths(name) ?? [];
  const directory = searchPaths
    .map((searchPath) => join(searchPath, name))
    .find((candidate) => existsSync(join(candidate, "package.json")));

  return directory && realpathSync(directory);
}

/**
 * Returns the closest folder at or above `fromDir` that has a `pnpm-workspace.yaml`.
 * @param {string} fromDir
 * @throws {Error} When no folder has one.
 */
export function findWorkspaceRoot(fromDir) {
  for (let directory = fromDir; ; directory = dirname(directory)) {
    if (existsSync(join(directory, "pnpm-workspace.yaml"))) {
      return directory;
    }

    if (dirname(directory) === directory) {
      throw new Error(`No pnpm-workspace.yaml found above ${fromDir}`);
    }
  }
}

/**
 * @param {string} directory
 * @returns {Promise<PackageInfo>}
 */
export async function readPackageInfo(directory) {
  /** @type {import("type-fest").PackageJson} */
  const pkg = JSON.parse(
    await readFile(join(directory, "package.json"), "utf-8"),
  );

  return {
    dependencies: /** @type {Record<string, string>} */ (
      pkg.dependencies ?? {}
    ),
    name: `${pkg.name}`,
    path: realpathSync(directory),
    peerDependencies: /** @type {Record<string, string>} */ (
      pkg.peerDependencies ?? {}
    ),
  };
}

/**
 * Returns the packages in the bundled folders and the packages in `privatePackages`, once each and sorted by name.
 * It leaves out folders without a `package.json`.
 * @param {string} packageRoot - The package being built.
 * @param {string} workspaceRoot
 * @param {string[]} privatePackages - Resolved from `packageRoot`.
 * @throws {Error} With code `PRIVATE_PACKAGE_NOT_FOUND` and the `packageName` when a listed package doesn't resolve.
 * @returns {Promise<PackageInfo[]>}
 */
export async function readBundledPackages(
  packageRoot,
  workspaceRoot,
  privatePackages,
) {
  const folders = await Promise.all(
    BUNDLED_PACKAGE_FOLDERS.map(async (folder) => {
      const entries = await readdir(join(workspaceRoot, folder), {
        withFileTypes: true,
      }).catch((error) => {
        if (error.code === "ENOENT") {
          return [];
        }

        throw error;
      });

      return entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(workspaceRoot, folder, entry.name))
        .filter((directory) => existsSync(join(directory, "package.json")));
    }),
  );

  const listed = privatePackages.map((name) => {
    const directory = findInstalledPackage(packageRoot, name);
    if (!directory) {
      throw Object.assign(
        new Error(
          `Cannot resolve the private package "${name}" from ${packageRoot}`,
        ),
        { code: "PRIVATE_PACKAGE_NOT_FOUND", packageName: name },
      );
    }

    return directory;
  });

  const packages = await Promise.all(
    [...folders.flat(), ...listed].map(readPackageInfo),
  );
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));

  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}
