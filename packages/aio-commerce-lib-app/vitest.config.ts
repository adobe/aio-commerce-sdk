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

import { baseConfig } from "@aio-commerce-sdk/config-vitest/vitest.config.base";
import { defineConfig, mergeConfig } from "vitest/config";

import { getVariables } from "./build.variables";

const TEMPLATE_FILES = [
  "./source/project/templates/**",
  "./source/deprecated/commands/templates/**",
];
const BARREL_FILES = ["./source/**/index.ts"];

const buildVariables = await getVariables();

export default mergeConfig(
  baseConfig,
  defineConfig({
    define: {
      ...buildVariables,
    },
    plugins: [],

    test: {
      coverage: {
        // Exclude barrel files and template files
        exclude: [...BARREL_FILES, ...TEMPLATE_FILES],
      },
      setupFiles: ["./test/setup/global.ts"],
    },
  }),
);
