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

import { rm, stat } from "node:fs/promises";

import { spawnDetached } from "@aio-commerce-sdk/scripting-utils/process";
import { HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

import Unassociate from "#commands/commerce/app/unassociate";
import UnassociateStatus from "#commands/commerce/app/unassociate/status";
import {
  camsRequests,
  extension,
  planPreview,
  problem,
  REMOVED_ASSOCIATION,
  run,
  serve,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
} from "#test/fixtures/cams";
import { runCommand } from "#test/fixtures/run-command";

import type { Command } from "@oclif/core";

// Starting the watcher spawns a detached process, which the tests replace.
vi.mock(
  "@aio-commerce-sdk/scripting-utils/process",
  async (importOriginal) => ({
    ...(await importOriginal()),
    spawnDetached: vi.fn(() => ({})),
  }),
);

setupCamsTest();

const WORKSPACE = "GET /v1/workspaces/ws-1/extensions";
const PREVIEW = "POST /v1/extensions/ext-1/uninstallation/preview";
const START = "POST /v1/extensions/ext-1/uninstallation";
const SYNC = "POST /v1/extensions/ext-1/uninstallation/run-1/sync";
const DELETE = "DELETE /v1/extensions/ext-1";
const WATCHER_LOG = /aio-commerce-app-uninstall-run-1\.log$/u;

const UNASSOCIATED = {
  appCleanup: "DONE",
  extension: { currentStatus: "UNASSOCIATED", id: "ext-1" },
};

async function runJson(command: typeof Command, argv: string[] = []) {
  const result = await runCommand(command, ["--json", ...argv]);
  return { ...result, json: JSON.parse(result.stdout) };
}

function serveDeletion() {
  serve("delete", "", () => HttpResponse.json(UNASSOCIATED));
}

describe("aio commerce app unassociate", () => {
  test("uninstalls with the previewed plan, follows the run, then removes the association", async () => {
    serveAssociation();
    serve("post", "/uninstallation/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    serve("post", "/uninstallation", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );
    serve("post", "/uninstallation/run-1/sync", () =>
      HttpResponse.json(run("run-1", "succeeded")),
    );
    serveDeletion();

    const { exitCode, json } = await runJson(Unassociate, ["-y"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      appCleanup: "DONE",
      extensionId: "ext-1",
      kind: "unassociated",
      run: run("run-1", "succeeded"),
    });
    expect(camsRequests).toEqual([WORKSPACE, PREVIEW, START, SYNC, DELETE]);
  });

  test.each([
    {
      name: "the preview has no plan",
      previewAnswer: () => new HttpResponse(null, { status: 204 }),
      requests: [WORKSPACE, PREVIEW, START, DELETE],
      startAnswers: [
        () => HttpResponse.json({ extension: extension("UNINSTALLED") }),
      ],
    },
    {
      name: "the start with a plan finds nothing to uninstall",
      previewAnswer: () => HttpResponse.json(planPreview("plan-1")),
      requests: [WORKSPACE, PREVIEW, START, START, DELETE],
      startAnswers: [
        () => problem("nothing-to-uninstall"),
        () => HttpResponse.json({ extension: extension("UNINSTALLED") }),
      ],
    },
    {
      name: "the app is not installed",
      previewAnswer: () => new HttpResponse(null, { status: 204 }),
      requests: [WORKSPACE, PREVIEW, START, DELETE],
      startAnswers: [() => problem("not-installed")],
    },
  ])(
    "uninstalls without a plan and removes the association when $name",
    async ({ previewAnswer, requests, startAnswers }) => {
      serveAssociation();
      serve("post", "/uninstallation/preview", previewAnswer);
      const answers = [...startAnswers];
      serve("post", "/uninstallation", () => {
        const answer = answers.shift();
        return answer?.();
      });
      serveDeletion();

      const { exitCode, json } = await runJson(Unassociate, ["-y"]);

      expect(exitCode).toBe(0);
      expect(json.kind).toBe("unassociated");
      expect(camsRequests).toEqual(requests);
    },
  );

  test("exits with 1 and keeps the association when the uninstallation fails", async () => {
    serveAssociation();
    serve("post", "/uninstallation/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    serve("post", "/uninstallation", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );
    serve("post", "/uninstallation/run-1/sync", () =>
      HttpResponse.json(
        run("run-1", "failed", { error: { key: "cleanup-failed" } }),
      ),
    );

    const { exitCode, json } = await runJson(Unassociate, ["-y"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("cleanup-failed");
    expect(camsRequests).not.toContain(DELETE);
  });

  test.each([
    { extensions: [], name: "has no association" },
    { extensions: [REMOVED_ASSOCIATION], name: "only had an association" },
  ])(
    "exits with 0 without asking when the workspace $name",
    async ({ extensions }) => {
      serveNoAssociation(extensions);

      const { exitCode, json } = await runJson(Unassociate);

      expect(exitCode).toBe(0);
      expect(json).toEqual({ kind: "already-unassociated" });
      expect(camsRequests).toEqual([WORKSPACE]);
    },
  );

  test("exits with 2 without -y when there is no terminal to confirm in", async () => {
    serveAssociation();

    const { exitCode, json } = await runJson(Unassociate);

    expect(exitCode).toBe(2);
    expect(json.error).toMatchObject({
      code: "confirmation-required",
      hint: "Check the uninstallation with `aio commerce app unassociate preview`, then add -y to confirm it.",
    });
    expect(camsRequests).toEqual([WORKSPACE]);
  });

  test("--no-follow leaves the run and the association to the watcher", async () => {
    stubAioConfigEnv({ CI: undefined, DEBUG: "1" });
    serveAssociation();
    serve("post", "/uninstallation/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    serve("post", "/uninstallation", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );

    const { exitCode, json } = await runJson(Unassociate, [
      "-y",
      "--no-follow",
    ]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "started",
      run: run("run-1", "pending"),
      watcherLog: expect.stringMatching(WATCHER_LOG),
    });
    const [{ args, env }] = vi.mocked(spawnDetached).mock.calls[0] ?? [{}];
    expect(args).toEqual(["commerce", "app", "watch", "uninstall", "run-1"]);
    expect(env).toMatchObject({ CI: "true" });
    expect(env).not.toHaveProperty("DEBUG");
    expect((await stat(json.watcherLog)).mode.toString(8).slice(-3)).toBe(
      "600",
    );
    await rm(json.watcherLog);
    expect(camsRequests).toEqual([WORKSPACE, PREVIEW, START]);
  });
});

describe("aio commerce app unassociate status", () => {
  test.each([{ extensions: [] }, { extensions: [REMOVED_ASSOCIATION] }])(
    "reports the workspace as unassociated once the association is gone ($extensions.length records)",
    async ({ extensions }) => {
      serveNoAssociation(extensions);

      const { exitCode, json } = await runJson(UnassociateStatus, ["run-1"]);

      expect(exitCode).toBe(0);
      expect(json).toEqual({ kind: "unassociated" });
    },
  );
});
