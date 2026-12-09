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
import { describe, expect, onTestFinished, test, vi } from "vitest";

import Watch from "#commands/app/watch/index";
import { extension, run } from "#test/fixtures/cams";
import { runCommand, settle } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
} from "#test/setup/cams";

import type { ExtensionStatus } from "@aio-commerce-sdk/cams-client";

setupCamsTest();

const DELETE = "DELETE /v1/extensions/ext-1";

function serveNewestStatus(status: ExtensionStatus, attemptId: string) {
  camsServer.use(
    createCamsHandler("get", "/v1/extensions/ext-1", () =>
      HttpResponse.json(
        extension(status, [
          { attemptId: "run-1", seq: 1, status: "UNINSTALLING" },
          { attemptId, seq: 2, status },
        ]),
      ),
    ),
  );
}

function serveUninstallRun(final: "failed" | "succeeded") {
  camsServer.use(
    createCamsHandler("get", "/v1/extensions/ext-1/uninstallation/run-1", () =>
      HttpResponse.json(run("run-1", "pending")),
    ),
    createCamsHandler(
      "post",
      "/v1/extensions/ext-1/uninstallation/run-1/sync",
      () => HttpResponse.json(run("run-1", final)),
    ),
  );
}

describe("aio commerce app watch", () => {
  test.each([
    {
      answer: () =>
        HttpResponse.json({
          appCleanup: "DONE",
          extension: extension("UNASSOCIATED"),
        }),
      name: "removes",
    },
    {
      answer: () => new HttpResponse(null, { status: 204 }),
      name: "finds already removed",
    },
  ])(
    "follows an uninstallation and then $name the association",
    async ({ answer }) => {
      serveAssociation();
      serveUninstallRun("succeeded");
      serveNewestStatus("UNINSTALLED", "run-1");
      camsServer.use(
        createCamsHandler("delete", "/v1/extensions/ext-1", answer),
      );

      const { exitCode } = await runCommand(Watch, [
        "uninstall",
        "run-1",
        "--workspace",
        "ws-1",
      ]);

      expect(exitCode).toBe(0);
      expect(camsRequests.at(-1)).toBe(DELETE);
    },
  );

  test.each([
    { attemptId: "run-1", status: "ASSOCIATED" },
    { attemptId: "run-2", status: "UNINSTALLED" },
  ] as const)(
    "keeps the association when the extension changed after the run ($status, $attemptId)",
    async ({ attemptId, status }) => {
      serveAssociation();
      serveUninstallRun("succeeded");
      serveNewestStatus(status, attemptId);

      const { exitCode } = await runCommand(Watch, [
        "uninstall",
        "run-1",
        "--workspace",
        "ws-1",
      ]);

      expect(exitCode).toBe(0);
      expect(camsRequests).not.toContain(DELETE);
    },
  );

  test("keeps the association when the uninstallation fails", async () => {
    serveAssociation();
    serveUninstallRun("failed");

    const { exitCode } = await runCommand(Watch, [
      "uninstall",
      "run-1",
      "--workspace",
      "ws-1",
    ]);

    expect(exitCode).toBe(1);
    expect(camsRequests).not.toContain(DELETE);
  });

  test("keeps syncing through failures for longer than a follow in the foreground", async () => {
    vi.useFakeTimers({
      fakeNodeBuiltins: true,
      toFake: ["setTimeout", "clearTimeout"],
    });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    serveAssociation();
    let syncs = 0;
    camsServer.use(
      createCamsHandler("get", "/v1/extensions/ext-1/installation/run-1", () =>
        HttpResponse.json(run("run-1", "pending")),
      ),
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/run-1/sync",
        () => {
          syncs += 1;
          return syncs <= 10
            ? createCamsProblem("upstream-app", {}, 503)
            : HttpResponse.json(run("run-1", "succeeded"));
        },
      ),
    );

    const { exitCode } = await settle(
      runCommand(Watch, ["install", "run-1", "--workspace", "ws-1"]),
    );

    expect(exitCode).toBe(0);
    expect(syncs).toBe(11);
  });

  test("exits with 0 when the association is already gone", async () => {
    serveNoAssociation();

    const { exitCode } = await runCommand(Watch, [
      "uninstall",
      "run-1",
      "--workspace",
      "ws-1",
    ]);

    expect(exitCode).toBe(0);
    expect(camsRequests).toEqual(["GET /v1/workspaces/ws-1/extensions"]);
  });
});
