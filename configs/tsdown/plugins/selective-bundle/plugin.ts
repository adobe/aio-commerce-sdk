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
} from "#plugins/selective-bundle/dependencies";
import {
  buildEnrichedPackageJson,
  collectSurvivingExternals,
  getBareModuleName,
  resolveRealPath,
  writeBuildArtifacts,
} from "#plugins/selective-bundle/helpers";
import {
  findWorkspaceRoot,
  readBundledPackages,
  readPackageInfo,
} from "#plugins/selective-bundle/packages";

import type { OutputBundle, Plugin } from "rolldown";
import type { Catalogs } from "#plugins/selective-bundle/dependencies";
import type { ManifestEntry } from "#plugins/selective-bundle/helpers";
import type { PackageInfo } from "#plugins/selective-bundle/packages";

export type SelectiveBundleOptions = {
  /**
   * Package names or globs, such as `@scope/*`. The plugin bundles a package that matches one and that the package
   * being built declares as a dependency, dev dependency or peer.
   */
  bundle?: string[];
};

type BuildContext = {
  packageRoot: string;

  /** The package being built. */
  target: PackageInfo;

  /** Sorted by name. */
  bundled: PackageInfo[];
  catalogs: Catalogs;
};

async function readBuildContext(
  packageRoot: string,
  patterns: string[],
): Promise<BuildContext> {
  const workspaceRoot = findWorkspaceRoot(packageRoot);
  const [target, bundled, catalogs] = await Promise.all([
    readPackageInfo(packageRoot),
    readBundledPackages(packageRoot, patterns),
    readCatalogs(workspaceRoot),
  ]);

  return { bundled, catalogs, packageRoot, target };
}

/** @param externalized - The bundled packages that import each external dependency. */
function buildManifest(
  context: BuildContext,
  bundle: OutputBundle,
  externalized: Map<string, Set<string>>,
) {
  const manifest: Record<string, ManifestEntry> = {};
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
 * Bundles the code of the packages that match `bundle`, and keeps their third-party dependencies external. Writes
 * `.build/package.json` with the dependencies that survive tree-shaking, and fails the build when their ranges conflict.
 */
export function selectiveBundlePlugin({
  bundle: patterns = [],
}: SelectiveBundleOptions = {}): Plugin {
  let contextPromise: Promise<BuildContext> | undefined;
  let context: BuildContext;

  const externalized = new Map<string, Set<string>>();

  return {
    async buildStart({ cwd }) {
      contextPromise ??= readBuildContext(cwd, patterns);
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
