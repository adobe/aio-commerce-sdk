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

import Watch from "#commands/commerce/app/watch";
import {
  camsRequests,
  extension,
  run,
  serve,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
} from "#test/fixtures/cams";
import { runCommand } from "#test/fixtures/run-command";

setupCamsTest();

const DELETE = "DELETE /v1/extensions/ext-1";

function serveNewestStatus(status: string, attemptId: string) {
  serve("get", "", () =>
    HttpResponse.json(
      extension(status, [
        { attemptId: "run-1", seq: 1, status: "UNINSTALLING" },
        { attemptId, seq: 2, status },
      ]),
    ),
  );
}

function serveUninstallRun(final: "failed" | "succeeded") {
  serve("get", "/uninstallation/run-1", () =>
    HttpResponse.json(run("run-1", "pending")),
  );
  serve("post", "/uninstallation/run-1/sync", () =>
    HttpResponse.json(run("run-1", final)),
  );
}

describe("aio commerce app watch", () => {
  test.each([
    {
      answer: () =>
        HttpResponse.json({
          appCleanup: "DONE",
          extension: { currentStatus: "UNASSOCIATED", id: "ext-1" },
        }),
      line: "Removed the association.",
      name: "removes",
    },
    {
      answer: () => new HttpResponse(null, { status: 204 }),
      line: "The association was already removed.",
      name: "finds already removed",
    },
  ])(
    "follows an uninstallation and then $name the association",
    async ({ answer, line }) => {
      serveAssociation();
      serveUninstallRun("succeeded");
      serveNewestStatus("UNINSTALLED", "run-1");
      serve("delete", "", answer);

      const { exitCode, stdout } = await runCommand(Watch, [
        "uninstall",
        "run-1",
      ]);

      expect(exitCode).toBe(0);
      expect(stdout).toContain(line);
      expect(camsRequests.at(-1)).toBe(DELETE);
    },
  );

  test.each([
    { attemptId: "run-1", status: "ASSOCIATED" },
    { attemptId: "run-2", status: "UNINSTALLED" },
  ])(
    "keeps the association when the extension changed after the run ($status, $attemptId)",
    async ({ attemptId, status }) => {
      serveAssociation();
      serveUninstallRun("succeeded");
      serveNewestStatus(status, attemptId);

      const { exitCode } = await runCommand(Watch, ["uninstall", "run-1"]);

      expect(exitCode).toBe(0);
      expect(camsRequests).not.toContain(DELETE);
    },
  );

  test("keeps the association when the uninstallation fails", async () => {
    serveAssociation();
    serveUninstallRun("failed");

    const { exitCode } = await runCommand(Watch, ["uninstall", "run-1"]);

    expect(exitCode).toBe(1);
    expect(camsRequests).not.toContain(DELETE);
  });

  test("exits with 0 when the association is already gone", async () => {
    serveNoAssociation();

    const { exitCode } = await runCommand(Watch, ["uninstall", "run-1"]);

    expect(exitCode).toBe(0);
    expect(camsRequests).toEqual(["GET /v1/workspaces/ws-1/extensions"]);
  });
});
