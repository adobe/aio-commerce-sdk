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

import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import semver from "semver";
import { parse } from "yaml";

import { findInstalledPackage } from "./packages.js";

/**
 * @typedef {import("./packages.js").PackageInfo} PackageInfo
 * @typedef {Record<string, Record<string, string>>} Catalogs
 */

/**
 * @typedef {Object} RangeDeclaration
 * @property {string} source - Name of the package that declares the dependency
 * @property {"dependencies" | "peerDependencies"} field - Where the package declares it
 * @property {string} specifier - The specifier as written (e.g. `catalog:`, `workspace:*`, `^1.2.0`)
 * @property {string | null} range - The semver range the specifier resolves to, or `null` when it has none
 */

/**
 * Reads the default and named catalogs of the workspace.
 * @param {string} workspaceRoot - The root of the workspace.
 * @returns {Promise<Catalogs>}
 */
export async function readCatalogs(workspaceRoot) {
  const { catalog = {}, catalogs = {} } =
    parse(
      await readFile(join(workspaceRoot, "pnpm-workspace.yaml"), "utf-8"),
    ) ?? {};

  return { default: catalog, ...catalogs };
}

/**
 * Resolves a dependency specifier to a semver range: `catalog:` from the workspace catalogs and `workspace:` from the
 * version of the workspace package it points to.
 * @param {string} specifier - The specifier as written.
 * @param {string} dependency - The dependency name.
 * @param {PackageInfo} pkg - The package that declares it.
 * @param {Catalogs} catalogs - The workspace catalogs.
 */
function resolveRange(specifier, dependency, pkg, catalogs) {
  if (specifier.startsWith("catalog:")) {
    const catalog = specifier.slice("catalog:".length) || "default";
    return catalogs[catalog]?.[dependency] ?? null;
  }

  if (specifier.startsWith("workspace:")) {
    const range = specifier.slice("workspace:".length);
    if (!["*", "^", "~"].includes(range)) {
      return range;
    }

    const directory = findInstalledPackage(pkg.path, dependency);
    if (!directory) {
      return null;
    }

    const { version } = JSON.parse(
      readFileSync(join(directory, "package.json"), "utf-8"),
    );

    return range === "*" ? version : `${range}${version}`;
  }

  return semver.validRange(specifier) ? specifier : null;
}

/**
 * Lists where a package declares a dependency, in `dependencies` and `peerDependencies`.
 * @param {PackageInfo} pkg - The package.
 * @param {string} dependency - The dependency name.
 * @param {Catalogs} catalogs - The workspace catalogs.
 * @returns {RangeDeclaration[]}
 */
export function readDeclarations(pkg, dependency, catalogs) {
  /** @type {const} */
  const fields = ["dependencies", "peerDependencies"];

  return fields.flatMap((field) => {
    const specifier = pkg[field][dependency];
    if (specifier === undefined) {
      return [];
    }

    return [
      {
        field,
        range: resolveRange(specifier, dependency, pkg, catalogs),
        source: pkg.name,
        specifier,
      },
    ];
  });
}

/**
 * Checks whether a declaration accepts only versions that another one accepts too.
 * @param {RangeDeclaration} declaration
 * @param {RangeDeclaration} other
 */
function isWithin(declaration, other) {
  if (declaration.specifier === other.specifier) {
    return true;
  }

  return (
    declaration.range !== null &&
    other.range !== null &&
    // Without it, a prerelease such as `1.2.0-beta.1` would not count as inside `^1.0.0`.
    semver.subset(declaration.range, other.range, { includePrerelease: true })
  );
}

/**
 * Picks the range of a dependency to declare for the bundled packages: the narrowest of their ranges, which every
 * other one must contain. The package being built may declare the dependency itself, with a range inside that one.
 * @param {string} dependency - The dependency name.
 * @param {RangeDeclaration[]} bundled - The declarations of the bundled packages that import it.
 * @param {RangeDeclaration[]} own - The declarations of the package being built.
 * @throws {Error} With code `DEPENDENCY_RANGE_CONFLICT`, the `dependency` and every `declarations` involved, if the
 * ranges cannot be reconciled.
 */
export function reconcileRanges(dependency, bundled, own) {
  const narrowest = bundled.find((declaration) =>
    bundled.every((other) => isWithin(declaration, other)),
  );

  if (
    !narrowest ||
    own.some((declaration) => !isWithin(declaration, narrowest))
  ) {
    const declarations = [...own, ...bundled];
    const ranges = declarations.map(
      ({ source, field, specifier }) => `${specifier} (${source} ${field})`,
    );

    throw Object.assign(
      new Error(
        `Cannot reconcile the ranges of "${dependency}": ${ranges.join(", ")}`,
      ),
      { code: "DEPENDENCY_RANGE_CONFLICT", declarations, dependency },
    );
  }

  return narrowest;
}
