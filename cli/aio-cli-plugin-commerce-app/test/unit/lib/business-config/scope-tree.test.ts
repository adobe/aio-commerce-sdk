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

import { describe, expect, test } from "vitest";

import {
  countCommerceScopes,
  formatScopeTree,
} from "#lib/business-config/scope-tree";

const STORE_VIEW = {
  code: "default",
  id: "3",
  label: "Default Store View",
  level: "store_view",
};
const WEBSITE = {
  children: [STORE_VIEW],
  code: "base",
  id: "2",
  label: "Main Website",
  level: "website",
};
const GLOBAL = { code: "global", id: "1", label: "Global", level: "global" };
const COMMERCE = {
  children: [WEBSITE],
  code: "commerce",
  id: "4",
  label: "Commerce",
  level: "commerce",
};

describe("formatScopeTree", () => {
  test("indents each scope under its parent", () => {
    expect(formatScopeTree([GLOBAL, COMMERCE])).toEqual([
      "global (Global)",
      "commerce (Commerce)",
      "  website:base (Main Website)",
      "    store_view:default (Default Store View)",
    ]);
  });
});

describe("countCommerceScopes", () => {
  test("counts the commerce scope and every scope under it", () => {
    expect(countCommerceScopes([GLOBAL, COMMERCE])).toBe(3);
  });
});
