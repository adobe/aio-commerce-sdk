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

import { smartBundlePlugin } from "@aio-commerce-sdk/config-tsdown/smart-bundle";
import { baseConfig } from "@aio-commerce-sdk/config-tsdown/tsdown.config.base";
import { mergeConfig } from "tsdown";

import { COMMAND_FOLDERS } from "./source/lib/command-folders.ts";

// oclif takes a command's id from its path under dist/commands, and a folder's `index` is the folder's command.
// Each folder of commands builds under its topic.
export default {
  ...mergeConfig(baseConfig, {
    dts: false,
    entry: Object.fromEntries(
      Object.entries(COMMAND_FOLDERS).map(([folder, topic]) => [
        `commands/${topic.join("/")}/*`,
        `./source/${folder}/**/index.ts`,
      ]),
    ),
    format: "esm",
    outDir: "dist",
  }),
  // mergeConfig appends plugin lists, so this one replaces the base config's bundle plugin.
  plugins: [
    smartBundlePlugin({
      bundle: ["@aio-commerce-sdk/*"],
    }),
  ],
};
