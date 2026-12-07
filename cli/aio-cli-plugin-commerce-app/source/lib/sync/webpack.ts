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

import { createRequire } from "node:module";
import { join } from "node:path";

import * as v from "valibot";

import { formatNewFile } from "#lib/files";

import type { ProjectDraft } from "@adobe/aio-cli-lib-commerce/project";
import type { PackageNeeds } from "@adobe/aio-commerce-lib-app/project";

/** What App Builder's webpack build needs to compile TypeScript actions, as a webpack config. */
const TYPESCRIPT_WEBPACK_CONFIG = `"use strict";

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

/** What the project needs for the rule of {@link TYPESCRIPT_WEBPACK_CONFIG}: its loader. */
export const TYPESCRIPT_LOADER_PACKAGE: PackageNeeds = {
  devDependencies: { "ts-loader": "^9.6.2" },
};

/** How the webpack build compiles TypeScript actions after a sync. */
export type WebpackTypeScript =
  | { status: "not-needed" }
  | {
      /**
       * - `present`: the project's config has the rule.
       * - `created`: the sync wrote the config.
       * - `missing`: the project's config has no rule the plugin can find.
       */
      status: "created" | "missing" | "present";
      path: string;
    };

/**
 * Describes a webpack config without the TypeScript rule: the problem and the rule to add.
 *
 * @param path - The webpack config, relative to the project root.
 */
export function describeMissingTypeScriptRule(path: string) {
  return {
    message: `${path} has no rule that compiles TypeScript actions that the plugin can find.`,
    remediation: `Make sure it compiles .ts files, as this config does:\n${TYPESCRIPT_WEBPACK_CONFIG.trimEnd()}`,
  };
}

/** A webpack rule whose `test` matches TypeScript files. */
const TypeScriptRuleSchema = v.object({
  test: v.pipe(
    v.instance(RegExp),
    v.check((test) => test.test("action.ts")),
  ),
});

/** A webpack config object with a {@link TypeScriptRuleSchema rule for TypeScript}. */
const TypeScriptConfigSchema = v.object({
  module: v.object({
    rules: v.pipe(
      v.array(v.unknown()),
      v.someItem((rule) => v.is(TypeScriptRuleSchema, rule)),
    ),
  }),
});

/** A webpack config, or a list of configs, with the TypeScript rule. */
const WebpackConfigSchema = v.union([
  TypeScriptConfigSchema,
  v.pipe(
    v.array(v.unknown()),
    v.someItem((entry) => v.is(TypeScriptConfigSchema, entry)),
  ),
]);

/**
 * Makes App Builder's webpack build compile TypeScript actions. Without a webpack config, it
 * creates one with the TypeScript rule. It never edits the project's config: a config that exports
 * an object, or an array of them, with the rule is `present`, and any other config, such as one
 * that exports a function or throws while it loads, is `missing`.
 *
 * @param files - The project's files.
 * @param typeScriptActions - Whether the actions are TypeScript.
 */
export async function reconcileWebpack(
  files: ProjectDraft,
  typeScriptActions: boolean,
) {
  if (!typeScriptActions) {
    return { status: "not-needed" } satisfies WebpackTypeScript;
  }

  // App Builder reads only a CommonJS webpack config, so a new one is `.cjs`.
  const path =
    (await files.read("webpack-config.js")) === undefined
      ? "webpack-config.cjs"
      : "webpack-config.js";

  if ((await files.read(path)) === undefined) {
    await files.write(
      path,
      await formatNewFile(join(files.root, path), TYPESCRIPT_WEBPACK_CONFIG),
    );
    return { path, status: "created" } satisfies WebpackTypeScript;
  }

  let config: unknown;
  try {
    config = createRequire(import.meta.url)(join(files.root, path));
  } catch {
    return { path, status: "missing" } satisfies WebpackTypeScript;
  }

  const hasRule = v.is(WebpackConfigSchema, config);

  return {
    path,
    status: hasRule ? "present" : "missing",
  } satisfies WebpackTypeScript;
}
