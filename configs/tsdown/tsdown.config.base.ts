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

import { join } from "node:path";

import { selectiveBundlePlugin } from "#plugins/selective-bundle/plugin";

import type { UserConfig } from "tsdown";

const OUT_DIR = "./dist";
const ADOBE_LICENSE_BANNER = `
/**
 * @license
 *
 * Copyright ${new Date().getFullYear()} Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */
`.trimStart();

/**
 * Base configuration to extend from for all TSDown configurations.
 * @see https://tsdown.dev/options/config-file
 */
export const baseConfig: UserConfig = {
  banner: ADOBE_LICENSE_BANNER,

  // sdk-prepack packs `.build/package.json`, so a file from an older build must not survive the next one.
  clean: [OUT_DIR, ".build"],

  dts: true,
  entry: [],

  failOnWarn: "ci-only",
  format: {
    cjs: {
      outputOptions: {
        dir: join(OUT_DIR, "cjs"),
      },
    },
    esm: {
      outputOptions: {
        dir: join(OUT_DIR, "es"),
      },
    },
  },
  minify: false,

  nodeProtocol: "strip",
  outputOptions: {
    dir: OUT_DIR,
    minifyInternalExports: true,
  },

  plugins: [
    selectiveBundlePlugin({
      bundle: ["@aio-commerce-sdk/*", "@aio-cli-plugin-commerce/common"],
    }),
  ],

  publint: true,
  treeshake: true,
};
