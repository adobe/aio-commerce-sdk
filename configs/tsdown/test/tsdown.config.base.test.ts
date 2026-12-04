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
import { join } from "node:path";

import { withTempFiles } from "@aio-commerce-sdk/scripting-utils/filesystem";
import { build, mergeConfig } from "tsdown";
import { expect, test } from "vitest";

import { baseConfig } from "../tsdown.config.base.ts";

test("a build removes the .build folder left by an earlier build", async () => {
  const files = {
    ".build/package.json": JSON.stringify({ name: "@fx/stale" }),
    "index.js": "export const value = 1;",
    "package.json": JSON.stringify({
      name: "@fx/package",
      type: "module",
      version: "1.0.0",
    }),
  };

  await withTempFiles(files, async (root) => {
    await build({
      ...mergeConfig(baseConfig, {
        config: false,
        cwd: root,
        dts: false,
        entry: ["index.js"],
        logLevel: "silent",
        publint: false,
      }),
      plugins: [],
    });

    expect(existsSync(join(root, "dist/es/index.mjs"))).toBe(true);
    expect(existsSync(join(root, ".build"))).toBe(false);
  });
});
