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
import { runCommand } from "#test/fixtures/run-command";

setupCamsTest();

async function upgradeStart(argv: string[] = []) {
  const result = await runCommand(Upgrade, ["--json", ...argv]);
  return { ...result, json: JSON.parse(result.stdout) };
}

describe("aio commerce app upgrade", () => {
  test("follows the latest upgrade run when another upgrade is running", async () => {
    serveAssociation();
    serve("post", "/upgrades/preview", () =>
      problem("upgrade-conflict", { retryable: true }),
    );
    serve("get", "/upgrades", () =>
      HttpResponse.json(run("run-9", "in-progress")),
    );
    serve("post", "/upgrades/run-9/sync", () =>
      HttpResponse.json(run("run-9", "succeeded")),
    );

    const { exitCode, json } = await upgradeStart(["--follow"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "succeeded", run: run("run-9", "succeeded") });
  });

  test("exits with 0 when the app is already up to date", async () => {
    serveAssociation();
    serve("post", "/upgrades/preview", () => problem("already-current"));

    const { exitCode, json } = await upgradeStart();

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "already-current",
      message: "Refused: already-current",
    });
  });
});
