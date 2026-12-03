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

/// <reference path="../build-variables.d.ts" />

import type { PackageNeeds, Scaffold } from "./types";

/** The content of the root `tsconfig.json`. */
const ROOT_TYPESCRIPT_CONFIG = {
  compilerOptions: {
    allowJs: true,
    checkJs: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  exclude: ["src/**/web-src/**"],
  extends: [
    "@tsconfig/bases/recommended",
    "@tsconfig/bases/node-ts",
    "@tsconfig/bases/node24",
  ],
  include: [
    "src/**/.generated/actions/**/*.js",
    "app.commerce.config.ts",
    "app.commerce.config.mts",
    "app.commerce.config.cts",
    "src/**/*.ts",
    "src/**/*.mts",
    "src/**/*.cts",
  ],
};

/** The root `tsconfig.json`, which type-checks the app config and the generated actions. */
export const TYPESCRIPT_SCAFFOLD: Scaffold = {
  files: {
    "tsconfig.json": `${JSON.stringify(ROOT_TYPESCRIPT_CONFIG, null, 2)}\n`,
  },
};

/** What `package.json` needs to type-check a TypeScript project. */
export const TYPESCRIPT_PACKAGE: PackageNeeds = {
  devDependencies: {
    "@tsconfig/bases": __TSCONFIG_BASES_VERSION__,
    "@types/node": __NODE_TYPES_VERSION__,
    typescript: __TYPESCRIPT_VERSION__,
  },
  scripts: [
    {
      command: "tsc --noEmit -p tsconfig.json",
      name: "typecheck:actions",
      partOf: "typecheck",
    },
  ],
};
