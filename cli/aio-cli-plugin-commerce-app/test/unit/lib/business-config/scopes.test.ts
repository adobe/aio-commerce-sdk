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

import { findScopes } from "#lib/business-config/scopes";

const WEBSITE_ID = "6f1c2a1e-8d1b-4f6e-9d2a-3b7c5e9f0a11";

/** A Commerce tree with `default` at two levels, and a custom scope whose code has a colon. */
const TREE = [
  {
    children: [
      {
        children: [
          {
            code: "default",
            id: "store-view-default",
            label: "Default Store View",
            level: "store_view",
          },
        ],
        code: "default",
        id: WEBSITE_ID,
        label: "Main Website",
        level: "website",
      },
      { code: "eu:north", id: "custom-eu", label: "EU", level: "base" },
    ],
    code: "global",
    id: "global-id",
    label: "Global",
    level: "global",
  },
];

describe(findScopes, () => {
  test.each([
    { ids: ["global-id"], selector: "global" },
    { ids: [WEBSITE_ID], selector: WEBSITE_ID },
    { ids: [WEBSITE_ID, "store-view-default"], selector: "default" },
    { ids: ["store-view-default"], selector: "store_view:default" },
    { ids: ["custom-eu"], selector: "eu:north" },
    { ids: ["custom-eu"], selector: "base:eu:north" },
  ])("$selector names $ids", ({ ids, selector }) => {
    expect(findScopes(TREE, selector).map((scope) => scope.id)).toEqual(ids);
  });

  test.each([
    "website:missing",
    "missing",
    "6f1c2a1e-0000-4f6e-9d2a-3b7c5e9f0a11",
  ])("fails with scope-not-found for %s", (selector) => {
    expect(() => findScopes(TREE, selector)).toThrow(
      expect.objectContaining({ code: "scope-not-found" }),
    );
  });
});
