/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { readFileSync } from "node:fs";

import { baseConfig } from "@aio-commerce-sdk/config-tsdown/tsdown.config.base";
import { mergeConfig } from "tsdown";

import { getVariables } from "./build.variables.ts";

const RAW_QUERY = "?raw";
const RAW_IMPORT_PATTERN = /\?raw$/u;

/** Loads `?raw` imports as strings, as Vitest does. */
const rawImports = {
  load: {
    filter: { id: RAW_IMPORT_PATTERN },
    handler: (id: string) =>
      `export default ${JSON.stringify(readFileSync(id.slice(0, -RAW_QUERY.length), "utf-8"))};`,
  },
  name: "raw-imports",
};

const buildVariables = await getVariables();

export default mergeConfig(baseConfig, {
  copy: [
    {
      from: "./source/project/templates",
      to: "./dist/cjs/project",
    },
    {
      from: "./source/project/templates",
      to: "./dist/es/project",
    },
    {
      from: "./source/deprecated/commands/templates",
      to: "./dist/cjs/deprecated/commands",
    },
    {
      from: "./source/deprecated/commands/templates",
      to: "./dist/es/deprecated/commands",
    },
  ],

  define: {
    ...buildVariables,
  },
  dts: { tsc: { eager: true } },
  entry: [
    "./source/index.ts",
    "./source/actions/*/index.ts",
    "./source/config/index.browser.ts",
    "./source/config/index.node.ts",
    "./source/deprecated/commands/index.ts",
    "./source/management/index.ts",
    "./source/project/index.ts",
  ],

  plugins: [rawImports],
});
