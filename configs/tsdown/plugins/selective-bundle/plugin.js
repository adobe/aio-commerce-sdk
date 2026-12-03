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
 * @property {string[]} [privatePackages] - Packages outside the bundled folders to bundle too. Each name resolves from
 * the package being built.
 */

/**
 * @typedef {Object} BuildContext
 * @property {string} packageRoot
 * @property {import("./packages.js").PackageInfo} target - The package being built.
 * @property {import("./packages.js").PackageInfo[]} bundled - Sorted by name.
 * @property {import("./dependencies.js").Catalogs} catalogs
 */

/**
 * @param {string} packageRoot
 * @param {string[]} privatePackages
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
 * @param {BuildContext} context
 * @param {import("rolldown").OutputBundle} bundle
 * @param {Map<string, Set<string>>} externalized - The bundled packages that import each external dependency.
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
 * Bundles the code of the packages in the bundled folders and in `privatePackages`, and keeps their third-party
 * dependencies external. Writes `.build/package.json` with the dependencies that survive tree-shaking, and fails the
 * build when their ranges conflict.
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

        if (
          source.startsWith(".") ||
          source.startsWith("#") ||
          isAbsolute(source)
        ) {
          return null;
        }

        const resolved = resolveRealPath(importer);
        const pkg = context.bundled.find(
          ({ path }) => resolved === path || resolved.startsWith(path + sep),
        );

        if (!pkg) {
          return null;
        }

        const bare = getBareModuleName(source);
        if (context.bundled.some(({ name }) => name === bare)) {
          return null;
        }

        const importers = externalized.get(bare) ?? new Set();
        externalized.set(bare, importers.add(pkg.name));

        return { external: true, id: source };
      },
      // tsdown's deps plugin externalizes the dependencies of the package being built and hides them from later
      // plugins. Running first lets this one record them.
      order: "pre",
    },
  };
}
