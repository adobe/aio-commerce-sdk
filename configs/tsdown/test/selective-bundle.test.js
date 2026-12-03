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

import { mkdir, readFile, symlink } from "node:fs/promises";
import { dirname, join } from "node:path";

import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { build } from "tsdown";
import { describe, expect, test } from "vitest";

import { selectiveBundlePlugin } from "#plugins/selective-bundle/plugin.js";

const WORKSPACE = [
  "packages:",
  "  - packages/*",
  "  - packages-private/*",
  "  - packages-internal/*",
  "catalog:",
  "  dep-a: ^1.0.0",
].join("\n");

/**
 * The files of a fixture package whose default export uses every dependency it imports.
 * @param {string} directory
 * @param {Record<string, unknown>} manifest
 * @param {string[]} [imports]
 */
function fixturePackage(directory, manifest, imports = []) {
  const source = [
    ...imports.map(
      (dependency, index) => `import d${index} from "${dependency}";`,
    ),
    `export default () => [${imports.map((_, index) => `d${index}`).join(", ")}];`,
  ].join("\n");

  return {
    [`${directory}/index.js`]: source,
    [`${directory}/package.json`]: JSON.stringify({
      exports: "./index.js",
      type: "module",
      version: "1.0.0",
      ...manifest,
    }),
  };
}

/**
 * Builds `packages/target` of a fixture workspace with tsdown, as the SDK packages build, and returns the `.build/package.json` the plugin writes.
 * @param {Object} fixture
 * @param {Record<string, string>} fixture.files - The workspace files.
 * @param {Record<string, string>} fixture.links - Symlinks to create, from a `node_modules` path to a package folder.
 * @param {import("#plugins/selective-bundle/plugin.js").SelectiveBundleOptions} [fixture.options]
 */
async function buildTarget({ files, links, options }) {
  return await withTempFiles(
    { "pnpm-workspace.yaml": WORKSPACE, ...files },
    async (root) => {
      await Promise.all(
        Object.entries(links).map(async ([path, folder]) => {
          await mkdir(dirname(join(root, path)), { recursive: true });
          await symlink(join(root, folder), join(root, path), "dir");
        }),
      );

      const packageRoot = join(root, "packages/target");
      await build({
        config: false,
        cwd: packageRoot,
        dts: false,
        entry: ["index.js"],
        format: "esm",
        logLevel: "silent",
        plugins: [selectiveBundlePlugin(options)],
        publint: false,
      });

      return JSON.parse(
        await readFile(join(packageRoot, ".build/package.json"), "utf-8"),
      );
    },
  );
}

/**
 * A target package that imports the given packages, with each one linked from its `node_modules`.
 * @param {Record<string, unknown>} manifest
 * @param {Record<string, string>} imports - Package names mapped to their folders.
 */
function targetPackage(manifest, imports) {
  const source = Object.keys(imports)
    .map((name, index) => `export { default as p${index} } from "${name}";`)
    .join("\n");

  return {
    files: {
      "packages/target/index.js": source,
      "packages/target/package.json": JSON.stringify({
        name: "@fx/target",
        type: "module",
        version: "1.0.0",
        ...manifest,
      }),
    },
    links: Object.fromEntries(
      Object.entries(imports).map(([name, folder]) => [
        `packages/target/node_modules/${name}`,
        folder,
      ]),
    ),
  };
}

describe("selectiveBundlePlugin", () => {
  test("declares the dependencies of the packages in every bundled folder and of the listed ones", async () => {
    const { files, links } = targetPackage(
      { dependencies: { zeta: "^1.0.0" } },
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-internal/beta",
        "@fx/gamma": "external/gamma",
      },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          {
            dependencies: { "dep-a": "catalog:" },
            name: "@fx/alpha",
            private: true,
          },
          ["dep-a"],
        ),
        ...fixturePackage(
          "packages-internal/beta",
          { dependencies: { "dep-b": "^2.0.0" }, name: "@fx/beta" },
          ["dep-b"],
        ),
        ...fixturePackage(
          "external/gamma",
          { dependencies: { "dep-c": "^3.0.0" }, name: "@fx/gamma" },
          ["dep-c"],
        ),
        ...fixturePackage(
          "packages-private/delta",
          { dependencies: { "dep-d": "^4.0.0" }, name: "@fx/delta" },
          ["dep-d"],
        ),
      },
      links,
      options: { privatePackages: ["@fx/gamma"] },
    });

    expect(Object.entries(pkg.dependencies)).toEqual([
      ["dep-a", "catalog:"],
      ["dep-b", "^2.0.0"],
      ["dep-c", "^3.0.0"],
      ["zeta", "^1.0.0"],
    ]);
  });

  test("reads a listed package that also lives in a bundled folder once", async () => {
    const { files, links } = targetPackage(
      {},
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-private/beta",
      },
    );

    await expect(
      buildTarget({
        files: {
          ...files,
          ...fixturePackage(
            "packages-private/alpha",
            { dependencies: { "dep-a": "^1.0.0" }, name: "@fx/alpha" },
            ["dep-a"],
          ),
          ...fixturePackage(
            "packages-private/beta",
            { dependencies: { "dep-a": "^2.0.0" }, name: "@fx/beta" },
            ["dep-a"],
          ),
        },
        links,
        options: { privatePackages: ["@fx/alpha"] },
      }),
    ).rejects.toMatchObject({
      errors: [
        {
          declarations: [
            { source: "@fx/alpha", specifier: "^1.0.0" },
            { source: "@fx/beta", specifier: "^2.0.0" },
          ],
          pluginCode: "DEPENDENCY_RANGE_CONFLICT",
        },
      ],
    });
  });

  test("skips a folder without a package.json in a bundled folder", async () => {
    const { files, links } = targetPackage(
      {},
      { "@fx/alpha": "packages-private/alpha" },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        "packages-private/leftover/dist/index.js": "export {};",
        ...fixturePackage(
          "packages-private/alpha",
          { dependencies: { "dep-a": "^1.0.0" }, name: "@fx/alpha" },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({ "dep-a": "^1.0.0" });
  });

  test("fails when a listed package cannot be resolved", async () => {
    const { files, links } = targetPackage({}, {});

    await expect(
      buildTarget({
        files,
        links,
        options: { privatePackages: ["@fx/missing"] },
      }),
    ).rejects.toMatchObject({
      errors: [
        {
          pluginCode: "PRIVATE_PACKAGE_NOT_FOUND",
          packageName: "@fx/missing",
        },
      ],
    });
  });

  test("declares the narrowest range when bundled packages declare nested ranges", async () => {
    const { files, links } = targetPackage(
      {},
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-private/beta",
      },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          { dependencies: { "dep-a": "catalog:" }, name: "@fx/alpha" },
          ["dep-a"],
        ),
        ...fixturePackage(
          "packages-private/beta",
          { dependencies: { "dep-a": "^1.2.0" }, name: "@fx/beta" },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({ "dep-a": "^1.2.0" });
  });

  test("declares a prerelease version that another bundled range contains", async () => {
    const { files, links } = targetPackage(
      {},
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-private/beta",
      },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          { dependencies: { "dep-a": "^1.0.0" }, name: "@fx/alpha" },
          ["dep-a"],
        ),
        ...fixturePackage(
          "packages-private/beta",
          { dependencies: { "dep-a": "1.2.0-beta.1" }, name: "@fx/beta" },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({ "dep-a": "1.2.0-beta.1" });
  });

  test("fails when bundled packages declare ranges where neither contains the other", async () => {
    const { files, links } = targetPackage(
      {},
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-private/beta",
      },
    );

    await expect(
      buildTarget({
        files: {
          ...files,
          ...fixturePackage(
            "packages-private/alpha",
            { dependencies: { "dep-a": "^1.0.0" }, name: "@fx/alpha" },
            ["dep-a"],
          ),
          ...fixturePackage(
            "packages-private/beta",
            { dependencies: { "dep-a": "^2.0.0" }, name: "@fx/beta" },
            ["dep-a"],
          ),
        },
        links,
      }),
    ).rejects.toMatchObject({
      errors: [
        {
          pluginCode: "DEPENDENCY_RANGE_CONFLICT",
          declarations: [
            { field: "dependencies", source: "@fx/alpha", specifier: "^1.0.0" },
            { field: "dependencies", source: "@fx/beta", specifier: "^2.0.0" },
          ],
          dependency: "dep-a",
        },
      ],
    });
  });

  test("declares a dependency that a bundled package lists as a peer as a peer", async () => {
    const { files, links } = targetPackage(
      {},
      { "@fx/alpha": "packages-private/alpha" },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          { name: "@fx/alpha", peerDependencies: { "dep-a": "^1.0.0" } },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({});
    expect(pkg.peerDependencies).toEqual({ "dep-a": "^1.0.0" });
  });

  test("declares a dependency as a peer when one bundled package lists it as a peer and another as a dependency", async () => {
    const { files, links } = targetPackage(
      {},
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-private/beta",
      },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          { name: "@fx/alpha", peerDependencies: { "dep-a": "^1.0.0" } },
          ["dep-a"],
        ),
        ...fixturePackage(
          "packages-private/beta",
          { dependencies: { "dep-a": "^1.2.0" }, name: "@fx/beta" },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({});
    expect(pkg.peerDependencies).toEqual({ "dep-a": "^1.2.0" });
  });

  test("fails when a bundled package declares a dependency and a peer that disagree", async () => {
    const { files, links } = targetPackage(
      {},
      { "@fx/alpha": "packages-private/alpha" },
    );

    await expect(
      buildTarget({
        files: {
          ...files,
          ...fixturePackage(
            "packages-private/alpha",
            {
              dependencies: { "dep-a": "^1.0.0" },
              name: "@fx/alpha",
              peerDependencies: { "dep-a": "^2.0.0" },
            },
            ["dep-a"],
          ),
        },
        links,
      }),
    ).rejects.toMatchObject({
      errors: [
        {
          pluginCode: "DEPENDENCY_RANGE_CONFLICT",
          declarations: [
            { field: "dependencies", source: "@fx/alpha", specifier: "^1.0.0" },
            {
              field: "peerDependencies",
              source: "@fx/alpha",
              specifier: "^2.0.0",
            },
          ],
          dependency: "dep-a",
        },
      ],
    });
  });

  test("keeps the range of the package being built when the bundled range contains it", async () => {
    const { files, links } = targetPackage(
      { dependencies: { "dep-a": "^1.5.0" } },
      { "@fx/alpha": "packages-private/alpha" },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          { dependencies: { "dep-a": "catalog:" }, name: "@fx/alpha" },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({ "dep-a": "^1.5.0" });
  });

  test("fails when the package being built declares a range wider than the bundled one", async () => {
    const { files, links } = targetPackage(
      { peerDependencies: { "dep-a": ">=1.0.0" } },
      { "@fx/alpha": "packages-private/alpha" },
    );

    await expect(
      buildTarget({
        files: {
          ...files,
          ...fixturePackage(
            "packages-private/alpha",
            { dependencies: { "dep-a": "^1.2.0" }, name: "@fx/alpha" },
            ["dep-a"],
          ),
        },
        links,
      }),
    ).rejects.toMatchObject({
      errors: [
        {
          pluginCode: "DEPENDENCY_RANGE_CONFLICT",
          declarations: [
            {
              field: "peerDependencies",
              source: "@fx/target",
              specifier: ">=1.0.0",
            },
            { field: "dependencies", source: "@fx/alpha", specifier: "^1.2.0" },
          ],
          dependency: "dep-a",
        },
      ],
    });
  });

  test("leaves a dependency that the package being built lists only as a peer out of its dependencies", async () => {
    const { files, links } = targetPackage(
      { peerDependencies: { "dep-a": "^1.2.0" } },
      { "@fx/alpha": "packages-private/alpha" },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        ...fixturePackage(
          "packages-private/alpha",
          { dependencies: { "dep-a": "catalog:" }, name: "@fx/alpha" },
          ["dep-a"],
        ),
      },
      links,
    });

    expect(pkg.dependencies).toEqual({});
    expect(pkg.peerDependencies).toEqual({ "dep-a": "^1.2.0" });
  });

  test("resolves a workspace range from the version of the workspace package", async () => {
    const { files, links } = targetPackage(
      {},
      {
        "@fx/alpha": "packages-private/alpha",
        "@fx/beta": "packages-private/beta",
      },
    );

    const pkg = await buildTarget({
      files: {
        ...files,
        "packages/lib/package.json": JSON.stringify({
          name: "@fx/lib",
          version: "1.2.0",
        }),
        ...fixturePackage(
          "packages-private/alpha",
          { dependencies: { "@fx/lib": "workspace:^" }, name: "@fx/alpha" },
          ["@fx/lib"],
        ),
        ...fixturePackage(
          "packages-private/beta",
          { dependencies: { "@fx/lib": "^1.0.0" }, name: "@fx/beta" },
          ["@fx/lib"],
        ),
      },
      links: {
        ...links,
        "packages-private/alpha/node_modules/@fx/lib": "packages/lib",
      },
    });

    expect(pkg.dependencies).toEqual({ "@fx/lib": "workspace:^" });
  });
});
