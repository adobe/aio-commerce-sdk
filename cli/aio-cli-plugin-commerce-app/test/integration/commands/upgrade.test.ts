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

import { HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import Upgrade from "#commands/commerce/app/upgrade";
import {
  problem,
  run,
  serve,
  serveAssociation,
  setupCamsTest,
} from "#test/fixtures/cams";
import { runJson } from "#test/fixtures/run-command";

setupCamsTest();

describe("aio commerce app upgrade", () => {
  test("follows the latest upgrade run when another upgrade is running", async () => {
    serveAssociation();
    serve("post", "/v1/extensions/ext-1/upgrades/preview", () =>
      problem("upgrade-conflict", { retryable: true }),
    );
    serve("get", "/v1/extensions/ext-1/upgrades", () =>
      HttpResponse.json(run("run-9", "in-progress")),
    );
    serve("post", "/v1/extensions/ext-1/upgrades/run-9/sync", () =>
      HttpResponse.json(run("run-9", "succeeded")),
    );

    const { exitCode, json } = await runJson(Upgrade, ["--follow"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "succeeded", run: run("run-9", "succeeded") });
  });

  test("exits with 0 when the app is already up to date", async () => {
    serveAssociation();
    serve("post", "/v1/extensions/ext-1/upgrades/preview", () =>
      problem("already-current"),
    );

    const { exitCode, json } = await runJson(Upgrade);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "already-current",
      message: expect.any(String),
    });
  });
});
