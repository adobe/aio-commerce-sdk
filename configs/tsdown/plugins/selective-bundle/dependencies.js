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
 * @property {string} source - The package that declares the dependency.
 * @property {"dependencies" | "peerDependencies"} field
 * @property {string} specifier - As written, for example `catalog:` or `^1.2.0`.
 * @property {string | null} range - `null` when the specifier has no semver range.
 */

/**
 * Returns the named catalogs, with the default catalog under `default`.
 * @param {string} workspaceRoot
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
 * @param {string} specifier
 * @param {string} dependency
 * @param {PackageInfo} pkg
 * @param {Catalogs} catalogs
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
 * @param {PackageInfo} pkg
 * @param {string} dependency
 * @param {Catalogs} catalogs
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
    // semver.subset leaves prereleases out of every range unless this option is set.
    semver.subset(declaration.range, other.range, { includePrerelease: true })
  );
}

/**
 * Returns the narrowest bundled declaration. Every other bundled declaration must contain it, and every declaration of
 * the package being built must fit inside it.
 * @param {string} dependency
 * @param {RangeDeclaration[]} bundled - From the bundled packages that import the dependency.
 * @param {RangeDeclaration[]} own - From the package being built.
 * @throws {Error} With code `DEPENDENCY_RANGE_CONFLICT`, the `dependency` and all the `declarations`, when a range
 * doesn't fit.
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
      ({ source, field, specifier }) => `${specifier} in ${source} ${field}`,
    );

    throw Object.assign(
      new Error(`Conflicting ranges for "${dependency}": ${ranges.join(", ")}`),
      { code: "DEPENDENCY_RANGE_CONFLICT", declarations, dependency },
    );
  }

  return narrowest;
}
