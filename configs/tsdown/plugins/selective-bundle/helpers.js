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

/**
 * Gets the bare module name from an import source string.
 * @param {string} source
 */
export function getBareModuleName(source) {
  if (source.startsWith("@")) {
    return source.split("/").slice(0, 2).join("/");
  }
  return source.split("/")[0];
}

/**
 * Resolves the real path of a file.
 * @param {string} filePath
 */
export function resolveRealPath(filePath) {
  try {
    return realpathSync(filePath);
  } catch {
    return filePath;
  }
}

/**
 * Collects the surviving externals from a bundle.
 * @param {import('rolldown').OutputBundle} bundle
 */
export function collectSurvivingExternals(bundle) {
  const externals = new Set();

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

/**
 * Creates a copy of the package's package.json with the manifest deps
 * merged in (skipping any it already declares as a dependency or peer).
 *
 * @param {string} packageRoot
 * @param {Record<string, { source: string; version: string }>} manifest
 */
export function buildEnrichedPackageJson(packageRoot, manifest) {
  const pkg = JSON.parse(
    readFileSync(resolve(packageRoot, "package.json"), "utf-8"),
  );

  pkg.dependencies ??= {};

  for (const [name, info] of Object.entries(manifest)) {
    if (!(name in pkg.dependencies || name in (pkg.peerDependencies ?? {}))) {
      pkg.dependencies[name] = info.version;
    }
  }

  pkg.dependencies = Object.fromEntries(
    Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)),
  );

  return pkg;
}

/**
 * Writes the manifest and enriched package.json to the .build/ directory.
 *
 * @param {string} buildDir
 * @param {Record<string, { source: string; version: string }>} manifest
 * @param {object} enrichedPkg
 */
export function writeBuildArtifacts(buildDir, manifest, enrichedPkg) {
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
