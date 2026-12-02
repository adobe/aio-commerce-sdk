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

import { describeStepChanges, renderStepTree } from "#cams/progress";

import type { RunStatus } from "@aio-commerce-sdk/cams-client";

function runWithSteps(eventsStatus: "in-progress" | "succeeded"): RunStatus {
  return {
    id: "run-1",
    startedAt: "2026-01-01T00:00:00Z",
    status: "in-progress",
    step: {
      children: [
        {
          children: [
            {
              children: [],
              id: "providers",
              meta: { label: "" },
              name: "providers",
              path: ["events", "providers"],
              status: eventsStatus,
            },
          ],
          id: "events",
          meta: { label: "Events" },
          name: "events",
          path: ["events"],
          status: "in-progress",
        },
        {
          children: [],
          id: "webhooks",
          meta: { label: "" },
          name: "webhooks",
          path: ["webhooks"],
          status: "pending",
        },
      ],
      id: "root",
      meta: { label: "Installation" },
      name: "installation",
      path: [],
      status: "in-progress",
    },
  };
}

describe(renderStepTree, () => {
  test("prints one indented line per step, with the label or else the name", () => {
    expect(renderStepTree(runWithSteps("succeeded"))).toEqual([
      "◐ Installation",
      "  ◐ Events",
      "    ✔ providers",
      "  ○ webhooks",
    ]);
  });
});

describe(describeStepChanges, () => {
  test("lists every step of the first poll", () => {
    expect(describeStepChanges(undefined, runWithSteps("in-progress"))).toEqual(
      [
        "Installation: in-progress",
        "Events: in-progress",
        "providers: in-progress",
        "webhooks: pending",
      ],
    );
  });

  test("lists only the steps whose status changed", () => {
    expect(
      describeStepChanges(
        runWithSteps("in-progress"),
        runWithSteps("succeeded"),
      ),
    ).toEqual(["providers: succeeded"]);
  });
});
