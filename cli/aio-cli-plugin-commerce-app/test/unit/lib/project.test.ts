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

import { satisfies } from "semver";
import { describe, expect, test } from "vitest";

import { isLibAppTooOld, LIB_APP_INSTALL_RANGE } from "#lib/project";

describe(isLibAppTooOld, () => {
  test.each([
    ["2.4.0", true],
    ["3.0.0-beta-20261201120000", false],
    ["3.0.0", false],
  ])("%s is too old: %s", (version, tooOld) => {
    expect(isLibAppTooOld(version)).toBe(tooOld);
  });
});

describe("LIB_APP_INSTALL_RANGE", () => {
  test.each([
    ["2.3.0", false],
    ["3.0.0-alpha-20261209163003", true],
    ["3.0.0", true],
    ["3.2.1", true],
    ["4.0.0", false],
  ])("%s is installable: %s", (version, installable) => {
    expect(satisfies(version, LIB_APP_INSTALL_RANGE)).toBe(installable);
  });
});
