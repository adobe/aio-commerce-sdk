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

import { findInstalledPackage } from "#plugins/selective-bundle/packages";

import type { PackageInfo } from "#plugins/selective-bundle/packages";

export type Catalogs = Record<string, Record<string, string>>;

export type RangeDeclaration = {
  /** The package that declares the dependency. */
  source: string;
  field: "dependencies" | "peerDependencies";

  /** As written, for example `catalog:` or `^1.2.0`. */
  specifier: string;

  /** `null` when the specifier has no semver range. */
  range: string | null;
};

/** Returns the named catalogs, with the default catalog under `default`. */
export async function readCatalogs(workspaceRoot: string): Promise<Catalogs> {
  const { catalog = {}, catalogs = {} } =
    parse(
      await readFile(join(workspaceRoot, "pnpm-workspace.yaml"), "utf-8"),
    ) ?? {};

  return { default: catalog, ...catalogs };
}

function resolveRange(
  specifier: string,
  dependency: string,
  pkg: PackageInfo,
  catalogs: Catalogs,
) {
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

export function readDeclarations(
  pkg: PackageInfo,
  dependency: string,
  catalogs: Catalogs,
): RangeDeclaration[] {
  const fields = ["dependencies", "peerDependencies"] as const;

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

function isWithin(declaration: RangeDeclaration, other: RangeDeclaration) {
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
 * @param bundled - From the bundled packages that import the dependency.
 * @param own - From the package being built.
 * @throws {Error} With code `DEPENDENCY_RANGE_CONFLICT`, the `dependency` and all the `declarations`, when a range
 * doesn't fit.
 */
export function reconcileRanges(
  dependency: string,
  bundled: RangeDeclaration[],
  own: RangeDeclaration[],
) {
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
