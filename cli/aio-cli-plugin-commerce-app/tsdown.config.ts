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

// oclif finds commands by walking dist/commands and takes each command's id from its file path, so
// each command is an entry named for its id, wherever its source lives.
export default {
  ...mergeConfig(baseConfig, {
    dts: false,
    entry: {
      "commands/commerce/app/associate": "./source/commands/associate/index.ts",
      "commands/commerce/app/config/encryption/doctor":
        "./source/commands/config/encryption/doctor/index.ts",
      "commands/commerce/app/config/encryption/setup":
        "./source/commands/config/encryption/setup/index.ts",
      "commands/commerce/app/doctor": "./source/commands/doctor/index.ts",
      "commands/commerce/app/hooks/post-app-deploy":
        "./source/commands/hooks/post-app-deploy/index.ts",
      "commands/commerce/app/hooks/pre-app-build":
        "./source/commands/hooks/pre-app-build/index.ts",
      "commands/commerce/app/hooks/pre-app-dev":
        "./source/commands/hooks/pre-app-dev/index.ts",
      "commands/commerce/app/hooks/pre-app-run":
        "./source/commands/hooks/pre-app-run/index.ts",
      "commands/commerce/app/info": "./source/commands/info/index.ts",
      "commands/commerce/app/init": "./source/commands/init/index.ts",
      "commands/commerce/app/install": "./source/commands/install/index.ts",
      "commands/commerce/app/install/preview":
        "./source/commands/install/preview/index.ts",
      "commands/commerce/app/install/status":
        "./source/commands/install/status/index.ts",
      "commands/commerce/app/sync": "./source/commands/sync/index.ts",
      "commands/commerce/app/unassociate":
        "./source/commands/unassociate/index.ts",
      "commands/commerce/app/unassociate/preview":
        "./source/commands/unassociate/preview/index.ts",
      "commands/commerce/app/unassociate/status":
        "./source/commands/unassociate/status/index.ts",
      "commands/commerce/app/upgrade": "./source/commands/upgrade/index.ts",
      "commands/commerce/app/upgrade/preview":
        "./source/commands/upgrade/preview/index.ts",
      "commands/commerce/app/upgrade/status":
        "./source/commands/upgrade/status/index.ts",
      "commands/commerce/app/watch": "./source/commands/watch/index.ts",
    },
    format: "esm",
    outDir: "dist",
  }),
  plugins: [bundleLibCore, baseConfig.plugins],
};
