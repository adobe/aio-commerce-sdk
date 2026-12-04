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

import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import type { OutputBundle } from "rolldown";
import type { PackageJson } from "type-fest";

export type ManifestEntry = {
  field: "dependencies" | "peerDependencies";

  /** The bundled package whose range is declared. */
  source: string;
  version: string;
};

/** Gets the bare module name from an import source string. */
export function getBareModuleName(source: string) {
  if (source.startsWith("@")) {
    return source.split("/").slice(0, 2).join("/");
  }
  return source.split("/")[0];
}

/** Resolves the real path of a file. */
export function resolveRealPath(filePath: string) {
  try {
    return realpathSync(filePath);
  } catch {
    return filePath;
  }
}

/** Collects the surviving externals from a bundle. */
export function collectSurvivingExternals(bundle: OutputBundle) {
  const externals = new Set<string>();

  for (const chunk of Object.values(bundle)) {
    if (chunk.type !== "chunk") {
      continue;
    }

    for (const imp of chunk.imports) {
      externals.add(getBareModuleName(imp));
    }
  }

  return externals;
}

function sortByName(dependencies: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(dependencies).sort(([a], [b]) => a.localeCompare(b)),
  );
}

/**
 * Returns the package's `package.json` with each manifest entry added to its field, unless the package already
 * declares that dependency or peer.
 */
export function buildEnrichedPackageJson(
  packageRoot: string,
  manifest: Record<string, ManifestEntry>,
) {
  const pkg: PackageJson = JSON.parse(
    readFileSync(resolve(packageRoot, "package.json"), "utf-8"),
  );

  pkg.dependencies ??= {};

  for (const [name, { field, version }] of Object.entries(manifest)) {
    if (!(name in pkg.dependencies || name in (pkg.peerDependencies ?? {}))) {
      pkg[field] = { ...pkg[field], [name]: version };
    }
  }

  pkg.dependencies = sortByName(pkg.dependencies as Record<string, string>);
  if (pkg.peerDependencies) {
    pkg.peerDependencies = sortByName(
      pkg.peerDependencies as Record<string, string>,
    );
  }

  return pkg;
}

/** Writes the manifest and enriched package.json to the .build/ directory. */
export function writeBuildArtifacts(
  buildDir: string,
  manifest: Record<string, ManifestEntry>,
  enrichedPkg: PackageJson,
) {
  if (!existsSync(buildDir)) {
    mkdirSync(buildDir, { recursive: true });
  }

  writeFileSync(
    resolve(buildDir, ".transitive-deps.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );

  writeFileSync(
    resolve(buildDir, "package.json"),
    `${JSON.stringify(enrichedPkg, null, 2)}\n`,
  );
}
