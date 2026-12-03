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
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, matchesGlob } from "node:path";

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
 * Returns the packages that the package being built declares and whose names match one of `patterns`, sorted by name.
 * It leaves out a declared package that isn't installed.
 * @param {string} packageRoot - The package being built.
 * @param {string[]} patterns - Package names or globs, such as `@scope/*`.
 * @returns {Promise<PackageInfo[]>}
 */
export async function readBundledPackages(packageRoot, patterns) {
  /** @type {import("type-fest").PackageJson} */
  const pkg = JSON.parse(
    await readFile(join(packageRoot, "package.json"), "utf-8"),
  );
  const declared = new Set(
    [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies].flatMap(
      (field) => Object.keys(field ?? {}),
    ),
  );
  const directories = [...declared]
    .filter((name) => patterns.some((pattern) => matchesGlob(name, pattern)))
    .flatMap((name) => findInstalledPackage(packageRoot, name) ?? []);
  const packages = await Promise.all(directories.map(readPackageInfo));

  return packages.sort((a, b) => a.name.localeCompare(b.name));
}
