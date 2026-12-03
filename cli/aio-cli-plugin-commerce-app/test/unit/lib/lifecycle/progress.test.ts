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

import { PassThrough } from "node:stream";
import { stripVTControlCharacters } from "node:util";

import { createLog } from "@aio-cli-plugin-commerce/common/output/log";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { describe, expect, test, vi } from "vitest";

import { createLineProgress, createProgress } from "#lib/lifecycle/progress";
import { run } from "#test/fixtures/cams";
import { collect } from "#test/fixtures/run-command";

function runWithSteps(eventsStatus: "in-progress" | "succeeded") {
  return run("run-1", "in-progress", {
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
  });
}

describe(createProgress, () => {
  test("on a live terminal, draws the title and one indented line per step, with the label or else the name", () => {
    vi.stubEnv("CI", "");
    const output = collect();
    const stderr = collect();
    const stdout = Object.assign(output.stream, { columns: 80, isTTY: true });

    createProgress("install", {
      log: createLog(stdout),
      stdin: new PassThrough(),
      stderr: stderr.stream,
      stderrLog: createLog(stderr.stream),
      stdout,
    }).update(runWithSteps("succeeded"));

    const [title, ...steps] = output.read().split("\n").slice(0, 5);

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

  test.each([
    [
      new CamsClientError("Unavailable", { retryable: true, status: 503 }),
      "CAMS answered with HTTP 503 (1/10), trying again.",
    ],
    [
      new CamsClientError("No answer", { retryable: true }),
      "CAMS did not answer (1/10), trying again.",
    ],
  ])("prints a line for each retry with its count (%s)", (error, line) => {
    const lines: string[] = [];

    createLineProgress("install", (printed) => lines.push(printed)).retry(
      error,
      1,
      10,
    );

    expect(lines).toEqual([line]);
  });
});
