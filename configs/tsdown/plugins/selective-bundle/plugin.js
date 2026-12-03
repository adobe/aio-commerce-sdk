// @ts-check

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

import { isAbsolute, resolve, sep } from "node:path";

import {
  readCatalogs,
  readDeclarations,
  reconcileRanges,
} from "./dependencies.js";
import {
  buildEnrichedPackageJson,
  collectSurvivingExternals,
  getBareModuleName,
  resolveRealPath,
  writeBuildArtifacts,
} from "./helpers.js";
import {
  findWorkspaceRoot,
  readBundledPackages,
  readPackageInfo,
} from "./packages.js";

/**
 * @typedef {Object} SelectiveBundleOptions
 * @property {string[]} [privatePackages] - Names of packages outside the workspace's bundled folders to bundle the same
 * way, resolved from the package being built.
 */

/**
 * @typedef {Object} BuildContext
 * @property {string} packageRoot - The directory of the package being built
 * @property {import("./packages.js").PackageInfo} target - The package being built
 * @property {import("./packages.js").PackageInfo[]} bundled - The packages bundled into it, sorted by name
 * @property {import("./dependencies.js").Catalogs} catalogs - The workspace catalogs
 */

/**
 * Reads the package being built, the packages bundled into it and the workspace catalogs.
 * @param {string} packageRoot - The directory of the package being built.
 * @param {string[]} privatePackages - Names of other packages to bundle.
 * @returns {Promise<BuildContext>}
 */
async function readBuildContext(packageRoot, privatePackages) {
  const workspaceRoot = findWorkspaceRoot(packageRoot);
  const [target, bundled, catalogs] = await Promise.all([
    readPackageInfo(packageRoot),
    readBundledPackages(packageRoot, workspaceRoot, privatePackages),
    readCatalogs(workspaceRoot),
  ]);

  return { bundled, catalogs, packageRoot, target };
}

/**
 * Lists the dependencies of the bundled packages that survived tree-shaking, each with the range to declare for it and
 * whether to declare it as a peer: it is one when any bundled package declares it as a peer.
 *
 * @param {BuildContext} context
 * @param {import("rolldown").OutputBundle} bundle
 * @param {Map<string, Set<string>>} externalized - Each externalized dependency, with the bundled packages that import it.
 * @throws {Error} With code `DEPENDENCY_RANGE_CONFLICT`, if the ranges of a dependency cannot be reconciled.
 */
function buildManifest(context, bundle, externalized) {
  /** @type {Record<string, import("./helpers.js").ManifestEntry>} */
  const manifest = {};
  const surviving = [...collectSurvivingExternals(bundle)]
    .filter((dependency) => externalized.has(dependency))
    .sort();

  for (const dependency of surviving) {
    const importers = externalized.get(dependency);
    const bundled = context.bundled
      .filter((pkg) => importers?.has(pkg.name))
      .flatMap((pkg) => readDeclarations(pkg, dependency, context.catalogs));

    if (bundled.length === 0) {
      continue;
    }

    const own = readDeclarations(context.target, dependency, context.catalogs);
    const { source, specifier } = reconcileRanges(dependency, bundled, own);
    // A peer needs the one copy the consumer installs, so a dependency of another bundled package can't replace it.
    const field = bundled.some(
      (declaration) => declaration.field === "peerDependencies",
    )
      ? "peerDependencies"
      : "dependencies";

    manifest[dependency] = { field, source, version: specifier };
  }

  return manifest;
}

/**
 * Rolldown plugin that bundles the source of the workspace's private packages (and of the packages listed in
 * `privatePackages`) while externalizing their third-party dependencies. After tree-shaking, it writes an enriched
 * `package.json` to `.build/` that declares the surviving dependencies, with ranges reconciled across the packages
 * that declare them.
 *
 * @param {SelectiveBundleOptions} [options]
 * @returns {import('rolldown').Plugin}
 */
export function selectiveBundlePlugin({ privatePackages = [] } = {}) {
  /** @type {Promise<BuildContext> | undefined} */
  let contextPromise;
  /** @type {BuildContext} */
  let context;

  /** @type {Map<string, Set<string>>} */
  const externalized = new Map();

  return {
    async buildStart({ cwd }) {
      contextPromise ??= readBuildContext(cwd, privatePackages);
      context = await contextPromise;
    },

    generateBundle(_options, bundle) {
      const manifest = buildManifest(context, bundle, externalized);
      const pkg = buildEnrichedPackageJson(context.packageRoot, manifest);

      writeBuildArtifacts(
        resolve(context.packageRoot, ".build"),
        manifest,
        pkg,
      );
    },
    name: "rolldown-plugin-selective-bundle-externals",

    resolveId: {
      handler(source, importer) {
        if (!importer) {
          return null;
        }

        // Internal references — always bundle
        if (
          source.startsWith(".") ||
          source.startsWith("#") ||
          isAbsolute(source)
        ) {
          return null;
        }

        // Not coming from a bundled package — not our concern
        const resolved = resolveRealPath(importer);
        const pkg = context.bundled.find(
          ({ path }) => resolved === path || resolved.startsWith(path + sep),
        );

        if (!pkg) {
          return null;
        }

        // Another bundled package — let the bundler handle it
        const bare = getBareModuleName(source);
        if (context.bundled.some(({ name }) => name === bare)) {
          return null;
        }

        // Third-party dep from inside a bundled package — externalize
        const importers = externalized.get(bare) ?? new Set();
        externalized.set(bare, importers.add(pkg.name));

        return { external: true, id: source };
      },
      // Before tsdown's deps plugin, which externalizes the dependencies of the package being built without
      // telling other plugins, so their ranges would never be reconciled.
      order: "pre",
    },
  };
}
