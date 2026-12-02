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
import { createRequire } from "node:module";
import { join } from "node:path";

import * as v from "valibot";

import type { PackageNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { ProjectFiles } from "#project/files";

/** The webpack config files App Builder reads at the project root, in the order it looks for them. */
const WEBPACK_CONFIG_PATHS = ["webpack-config.js", "webpack-config.cjs"];
const NEW_WEBPACK_CONFIG_PATH = "webpack-config.cjs";

/** What App Builder's webpack build needs to compile TypeScript actions, as a webpack config. App Builder reads only a CommonJS one. */
export const TYPESCRIPT_WEBPACK_CONFIG = `"use strict";

module.exports = {
  module: {
    rules: [
      {
        exclude: /node_modules/u,
        test: /\\.[cm]?tsx?$/u,
        use: {
          loader: "ts-loader",
          options: { compilerOptions: { noEmit: false } },
        },
      },
    ],
  },
  resolve: {
    extensionAlias: {
      ".cjs": [".cjs", ".cts"],
      ".js": [".js", ".ts"],
      ".mjs": [".mjs", ".mts"],
    },
    extensions: [".ts", ".tsx", ".mts", ".cts"],
  },
};
`;

/** The loader the TypeScript rule uses. */
const TYPESCRIPT_LOADER_PACKAGE: PackageNeeds = {
  devDependencies: { "ts-loader": "^9.6.2" },
};

/** How the webpack build compiles TypeScript actions after a sync. */
export type WebpackTypeScript =
  | { status: "not-needed" }
  | {
      /** `present` when the project's config has the rule, `created` when the sync wrote the config, `missing` when the project's config has no rule the plugin can find. */
      status: "created" | "missing" | "present";
      path: string;
    };

/** A webpack config object with a rule whose `test` matches TypeScript files. */
const TypeScriptConfigSchema = v.object({
  module: v.object({
    rules: v.pipe(
      v.array(v.unknown()),
      v.someItem((rule) =>
        v.is(
          v.object({
            test: v.pipe(
              v.instance(RegExp),
              v.check((test) => test.test("action.ts")),
            ),
          }),
          rule,
        ),
      ),
    ),
  }),
});

/**
 * Makes App Builder's webpack build compile TypeScript actions: creates a webpack config with the
 * TypeScript rule when the project has none. It never edits the project's config: it requires it
 * to tell whether it exports a config object, or an array of them, with the rule. App Builder also
 * calls a config that exports a function; the plugin doesn't, and reports such a config, or one
 * that throws while it loads, as missing the rule.
 *
 * @returns How the build compiles TypeScript, and what the package needs for it.
 */
export async function reconcileWebpack(
  files: ProjectFiles,
  typeScriptActions: boolean,
) {
  if (!typeScriptActions) {
    return { webpack: { status: "not-needed" } satisfies WebpackTypeScript };
  }

  const path = WEBPACK_CONFIG_PATHS.find((name) =>
    existsSync(join(files.root, name)),
  );

  if (path !== undefined) {
    let config: unknown;
    try {
      config = createRequire(import.meta.url)(join(files.root, path));
    } catch {
      return {
        webpack: { path, status: "missing" } satisfies WebpackTypeScript,
      };
    }

    const hasRule = [config]
      .flat()
      .some((entry) => v.is(TypeScriptConfigSchema, entry));

    return {
      webpack: {
        path,
        status: hasRule ? "present" : "missing",
      } satisfies WebpackTypeScript,
    };
  }

  await files.write(NEW_WEBPACK_CONFIG_PATH, TYPESCRIPT_WEBPACK_CONFIG, {
    format: true,
  });

  return {
    package: TYPESCRIPT_LOADER_PACKAGE,
    webpack: {
      path: NEW_WEBPACK_CONFIG_PATH,
      status: "created",
    } satisfies WebpackTypeScript,
  };
}
