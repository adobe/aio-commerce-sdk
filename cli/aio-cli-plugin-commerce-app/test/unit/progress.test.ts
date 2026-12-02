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

import { Writable } from "node:stream";
import { stripVTControlCharacters } from "node:util";

import { describe, expect, test } from "vitest";

import { createLineProgress, createLiveProgress } from "#cams/progress";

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

describe(createLiveProgress, () => {
  test("draws the title and one indented line per step, with the label or else the name", () => {
    const written: string[] = [];
    const stream = Object.assign(
      new Writable({
        write(chunk, _encoding, done) {
          written.push(String(chunk));
          done();
        },
      }),
      { columns: 80 },
    );

    createLiveProgress("install", stream).update(runWithSteps("succeeded"));

    const [title, ...steps] = stripVTControlCharacters(written.join(""))
      .split("\n")
      .slice(0, 5);

    expect(title).toContain("run-1");
    expect(steps).toEqual([
      "◐ Installation",
      "  ◐ Events",
      "    ✔ providers",
      "  ○ webhooks",
    ]);
  });
});

describe(createLineProgress, () => {
  test("prints the title and every step on the first poll, then only the steps whose status changed", () => {
    const lines: string[] = [];
    const progress = createLineProgress("install", (line) => lines.push(line));

    progress.update(runWithSteps("in-progress"));
    progress.update(runWithSteps("succeeded"));

    const [title, ...steps] = lines;

    expect(stripVTControlCharacters(title)).toContain("run-1");
    expect(steps).toEqual([
      "Installation: in-progress",
      "Events: in-progress",
      "providers: in-progress",
      "webhooks: pending",
      "providers: succeeded",
    ]);
  });
});
