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

import { baseConfig } from "@aio-commerce-sdk/config-tsdown/tsdown.config.base";
import { mergeConfig } from "tsdown";

const LIB_CORE = "@adobe/aio-commerce-lib-core/";
const requireFromCamsClient = createRequire(
  import.meta.resolve("@aio-commerce-sdk/cams-client/package.json"),
);

// The selective bundle plugin keeps the dependencies of private packages external, but the workspace
// exports of lib-core point at its TypeScript source, which `./bin/run.js` can't load.
const bundleLibCore = {
  name: "bundle-lib-core",
  resolveId: (source: string) =>
    source.startsWith(LIB_CORE) ? requireFromCamsClient.resolve(source) : null,
};

// oclif takes a command's id from its path under dist/commands, and a folder's `index` is the folder's command.
export default {
  ...mergeConfig(baseConfig, {
    dts: false,
    entry: { "commands/commerce/app/*": "./source/commands/**/index.ts" },
    format: "esm",
    outDir: "dist",
  }),
  plugins: [bundleLibCore, baseConfig.plugins],
};
