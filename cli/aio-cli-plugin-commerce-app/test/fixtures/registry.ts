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

import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { gunzipSync, gzipSync } from "node:zlib";

import { assembleReleasePlan } from "@changesets/assemble-release-plan";
import { readConfig } from "@changesets/config";
import { readPreState } from "@changesets/pre";
import { readChangesets } from "@changesets/read";
import { getPackages } from "@manypkg/get-packages";
import { packTar, unpackTar } from "modern-tar";
import * as v from "valibot";

import { LIB_APP } from "#project/lib-app";

/** The root of the SDK repository. */
const SDK_ROOT = new URL("../../../../", import.meta.url).pathname;

/** Where `pnpm turbo run build pack` puts each package's tarball, as `.github/DEVELOPMENT.md` documents. */
const LOCAL_TESTING_DIR = join(SDK_ROOT, ".local-testing");

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

const DependenciesSchema = v.optional(v.record(v.string(), v.string()));

/** The `package.json` of a tarball, with the fields the registry and the versioning read. */
const ManifestSchema = v.looseObject({
  dependencies: DependenciesSchema,
  devDependencies: DependenciesSchema,
  name: v.string(),
  optionalDependencies: DependenciesSchema,
  peerDependencies: DependenciesSchema,
  version: v.string(),
});

/** A package of the repository, packed as npm downloads it. */
export type PackedPackage = {
  manifest: v.InferOutput<typeof ManifestSchema>;
  tarball: Buffer;
};

/** The version of each workspace package once its pending changesets are released, as `changeset version` sets it. */
async function releaseVersions() {
  const packages = await getPackages(SDK_ROOT);
  const { config, errors } = await readConfig(SDK_ROOT, packages);

  if (errors) {
    throw new Error(`The changesets config is invalid: ${errors.join(", ")}`);
  }

  const plan = assembleReleasePlan(
    await readChangesets(SDK_ROOT),
    packages,
    config,
    await readPreState(SDK_ROOT),
  );

  return packages.packages.map(({ packageJson }) => ({
    name: packageJson.name,
    released:
      plan.releases.find((release) => release.name === packageJson.name)
        ?.newVersion ?? packageJson.version,
    source: packageJson,
  }));
}

/** The range that `pnpm pack` writes for a `workspace:` range, with the version the package will have. */
function packedRange(workspaceRange: string, version: string) {
  const range = workspaceRange.slice("workspace:".length);

  if (range === "*") {
    return version;
  }

  return range === "^" || range === "~" ? `${range}${version}` : range;
}

/**
 * Reads the tarballs of `.local-testing/` that `pnpm turbo run build pack` wrote for the current
 * workspace versions, and gives each the version its pending changesets release it at. The ranges
 * of their `workspace:` dependencies follow, as `pnpm pack` writes them after `changeset version`.
 *
 * @returns The packages, and the `package.json` of lib-app among them.
 * @throws If `.local-testing/` has no tarball of `@adobe/aio-commerce-lib-app`.
 */
export async function packedPackages() {
  const versions = await releaseVersions();
  const releasedVersion = new Map(
    versions.map(({ name, released }) => [name, released]),
  );

  const packed = await Promise.all(
    versions.map(async ({ name, released, source }) => {
      const file = join(
        LOCAL_TESTING_DIR,
        `${name.replace("@", "").replace("/", "-")}-${source.version}.tgz`,
      );

      if (!existsSync(file)) {
        return [];
      }

      const entries = await unpackTar(gunzipSync(await readFile(file)));
      const entry = entries.find(
        ({ header }) => header.name === "package/package.json",
      );
      const manifest = v.parse(
        ManifestSchema,
        JSON.parse(new TextDecoder().decode(entry?.data)),
      );

      manifest.version = released;

      for (const field of DEPENDENCY_FIELDS) {
        for (const [dependency, range] of Object.entries(source[field] ?? {})) {
          const version = releasedVersion.get(dependency);

          const ranges = manifest[field];

          if (
            ranges?.[dependency] &&
            version &&
            range.startsWith("workspace:")
          ) {
            ranges[dependency] = packedRange(range, version);
          }
        }
      }

      const data = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
      const tarball = gzipSync(
        await packTar(
          entries.map((item) =>
            item === entry
              ? { data, header: { ...item.header, size: data.byteLength } }
              : item,
          ),
        ),
      );

      return [{ manifest, tarball } satisfies PackedPackage];
    }),
  );

  const packages = packed.flat();
  const libApp = packages.find(({ manifest }) => manifest.name === LIB_APP);

  if (!libApp) {
    throw new Error(
      `${LOCAL_TESTING_DIR} has no ${LIB_APP} tarball. Run \`pnpm turbo run build pack\` at the repository root.`,
    );
  }

  return { libApp: libApp.manifest, packages };
}

/** A local npm registry, and the environment that points npm at it. */
export type Registry = {
  close: () => Promise<void>;

  /** Variables for npm: the registry, and an empty user config, so the user's `.npmrc` doesn't apply. */
  env: Record<string, string>;
};

/**
 * Starts an npm registry on a local port, in a worker thread, that serves `packages` and redirects
 * every other request to registry.npmjs.org.
 */
export async function startRegistry(
  packages: PackedPackage[],
): Promise<Registry> {
  const worker = new Worker(new URL("registry/server.mjs", import.meta.url), {
    workerData: { packages },
  });

  const url = await new Promise<string>((resolve, reject) => {
    worker.once("message", resolve);
    worker.once("error", reject);
  });

  const configDir = await mkdtemp(join(tmpdir(), "npmrc-"));
  const userConfig = join(configDir, ".npmrc");
  await writeFile(userConfig, "");

  return {
    close: async () => {
      const exited = new Promise((resolve) => worker.once("exit", resolve));
      worker.postMessage("close");
      await exited;
      await rm(configDir, { force: true, recursive: true });
    },
    env: {
      npm_config_audit: "false",
      npm_config_fund: "false",
      npm_config_registry: `${url}/`,
      npm_config_update_notifier: "false",
      npm_config_userconfig: userConfig,
    },
  };
}
