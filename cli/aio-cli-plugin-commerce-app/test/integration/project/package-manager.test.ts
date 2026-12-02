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

import { withTempFiles } from "@aio-commerce-sdk/scripting-utils/filesystem";
import { describe, expect, test } from "vitest";

import { isInstalled } from "#project/package-manager";
import { installPackage } from "#test/fixtures/lib-app";

describe(isInstalled, () => {
  test("counts a prerelease as installed for a range below it", async () => {
    await withTempFiles({}, async (projectDir) => {
      installPackage(projectDir, "@adobe/aio-commerce-lib-app", {
        "package.json": [
          "{",
          '  "name": "@adobe/aio-commerce-lib-app",',
          '  "version": "2.3.0-beta-20261201120000"',
          "}",
          "",
        ].join("\n"),
      });

      await expect(
        isInstalled(projectDir, "@adobe/aio-commerce-lib-app", "^2.2.0"),
      ).resolves.toBe(true);
    });
  });
});
