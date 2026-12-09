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

import { expect, test } from "vitest";

import { listPlanOperations } from "#lib/lifecycle/plan";

import type { Plan } from "@aio-commerce-sdk/cams-client";

const PLACED = {
  config: {
    description: "Fires when an order is placed.",
    label: "Order placed",
  },
  key: "plugin.order_placed",
};
const SHIPPED = {
  config: { description: "Fires when an order ships.", label: "Order shipped" },
  key: "plugin.order_shipped",
};
const SEED = {
  config: { description: "Seeds the catalog.", name: "Seed data" },
  key: "Seed data",
};

function plan(domains: Plan["domains"]): Plan {
  return {
    domains,
    id: "plan-1",
    issues: [],
    operation: "install",
    sourceVersion: null,
    targetVersion: "1.0.0",
  };
}

test("lists one line per item, with every operation that changes it folded in", () => {
  const listed = listPlanOperations(
    plan([
      {
        operations: [
          {
            itemRefs: [PLACED, SHIPPED],
            kind: "add",
            label: "Create Commerce event provider: My events",
            reason: "change",
          },
          {
            itemRefs: [PLACED],
            kind: "add",
            label: "Create event metadata: plugin.order_placed",
            reason: "change",
          },
          {
            itemRefs: [PLACED],
            kind: "add",
            label: "Create Commerce subscription: plugin.order_placed",
            reason: "change",
          },
          {
            itemRefs: [SHIPPED],
            kind: "remove",
            label: "Remove Commerce subscription: plugin.order_shipped",
            reason: "change",
          },
        ],
        path: ["installation", "eventing", "commerce"],
      },
      {
        operations: [
          {
            itemRefs: [SEED],
            kind: "add",
            label: 'Run custom installation step "Seed data"',
            reason: "change",
          },
        ],
        path: ["installation", "customInstallationSteps", "Seed data"],
      },
      {
        operations: [
          {
            itemRefs: [
              {
                config: { target: "sales_order_grid", title: "Orders" },
                key: "nativeUi.replacedPages.sales_order_grid",
              },
            ],
            kind: "add",
            label: 'Add Admin UI native UI page replacement "sales_order_grid"',
            reason: "change",
          },
        ],
        path: ["installation", "admin-ui", "register-extension"],
      },
    ]),
  );

  expect(listed).toEqual({
    changes: [
      'Add Commerce Event "Order placed": "Fires when an order is placed."',
      'Update Commerce Event "Order shipped": "Fires when an order ships."',
      'Run Installation Step "Seed data": "Seeds the catalog."',
      'Add Admin UI Component "Orders"',
    ],
    cleanup: [],
  });
});

test("lists an item that only drift changes as cleanup", () => {
  const listed = listPlanOperations(
    plan([
      {
        operations: [
          {
            itemRefs: [PLACED],
            kind: "update",
            label: "Update Commerce subscription: plugin.order_placed",
            reason: "drift",
          },
          {
            itemRefs: [SHIPPED],
            kind: "update",
            label: "Update Commerce subscription: plugin.order_shipped",
            reason: "drift",
          },
          {
            itemRefs: [SHIPPED],
            kind: "update",
            label: "Update event metadata: plugin.order_shipped",
            reason: "change",
          },
        ],
        path: ["installation", "eventing", "commerce"],
      },
    ]),
  );

  expect(listed).toEqual({
    changes: [
      'Update Commerce Event "Order shipped": "Fires when an order ships."',
    ],
    cleanup: [
      'Update Commerce Event "Order placed": "Fires when an order is placed."',
    ],
  });
});

test.each([
  ["no item", { itemRefs: [] }],
  ["no item refs, as older plans do", {}],
  [
    "an item without a config, such as a live-only resource",
    { itemRefs: [{ key: "nativeUi.replacedPages.x" }] },
  ],
])("lists an operation with %s by its own label", (_, refs) => {
  const listed = listPlanOperations(
    plan([
      {
        operations: [
          {
            ...refs,
            kind: "add",
            label: 'Add Admin UI native UI page replacement "x"',
            reason: "change",
          },
        ],
        path: ["installation", "admin-ui", "register-extension"],
      },
    ]),
  );

  expect(listed.changes).toEqual([
    'Add Admin UI native UI page replacement "x"',
  ]);
});
