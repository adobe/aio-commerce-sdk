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

import {
  createCamsHandler,
  createCamsProblem,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import Upgrade from "#commands/app/upgrade/index";
import { ASSOCIATED_TARGET, run } from "#test/fixtures/cams";
import { runJson } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  setupCamsTest,
} from "#test/setup/cams";

setupCamsTest();

describe("aio commerce app upgrade", () => {
  test("follows the latest upgrade run when another upgrade is running", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/ext-1/upgrades/preview", () =>
        createCamsProblem("upgrade-conflict", { retryable: true }),
      ),
      createCamsHandler("get", "/v1/extensions/ext-1/upgrades", () =>
        HttpResponse.json(run("run-9", "in-progress")),
      ),
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/upgrades/run-9/sync",
        () => HttpResponse.json(run("run-9", "succeeded")),
      ),
    );

    const { exitCode, json } = await runJson(Upgrade, ["--follow", "--yes"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      outcome: "unchanged",
      run: run("run-9", "succeeded"),
      target: ASSOCIATED_TARGET,
      timedOut: false,
    });
  });

  test("exits with 2 before a preview without -y when there is no terminal to confirm in", async () => {
    serveAssociation();

    const { exitCode, json } = await runJson(Upgrade);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("confirmation-required");
    expect(json.error.next).toContainEqual({
      argv: ["aio", "commerce", "app", "upgrade", "--plan", "<PLAN_ID>"],
      command: "aio commerce app upgrade --plan <PLAN_ID>",
    });
    expect(camsRequests).not.toContain(
      "POST /v1/extensions/ext-1/upgrades/preview",
    );
  });

  test("exits with 0 when the app is already up to date", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/ext-1/upgrades/preview", () =>
        createCamsProblem("already-current"),
      ),
    );

    const { exitCode, json } = await runJson(Upgrade, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      outcome: "unchanged",
      target: ASSOCIATED_TARGET,
    });
  });
});
