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

import { mkdtemp, readFile, watch } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import Unassociate from "#commands/commerce/app/unassociate";
import UnassociateStatus from "#commands/commerce/app/unassociate/status";
import {
  camsRequests,
  extension,
  planPreview,
  problem,
  run,
  serve,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
} from "#test/fixtures/cams";
import { FIXTURES_DIR } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type { Command } from "@oclif/core";

setupCamsTest();

const WORKSPACE = "GET /v1/workspaces/ws-1/extensions";
const PREVIEW = "POST /v1/extensions/ext-1/uninstallation/preview";
const START = "POST /v1/extensions/ext-1/uninstallation";
const SYNC = "POST /v1/extensions/ext-1/uninstallation/run-1/sync";
const DELETE = "DELETE /v1/extensions/ext-1";
const WATCHER_LOG = /aio-commerce-app-uninstall-run-1\.log$/u;

const UNASSOCIATED = {
  appCleanup: "DONE",
  extension: extension("UNASSOCIATED"),
};

async function runJson(command: typeof Command, argv: string[] = []) {
  const result = await runCommand(command, ["--json", ...argv]);
  return { ...result, json: JSON.parse(result.stdout) };
}

/** The script that stands in for the plugin's binary when the command starts the watcher. */
const RECORD_LAUNCH = join(FIXTURES_DIR, "watcher/record-launch.mjs");

/** Resolves with the contents of `dir/name` once a process creates it. */
async function waitForFile(dir: string, name: string) {
  for await (const { filename } of watch(dir)) {
    if (filename === name) {
      return await readFile(join(dir, name), "utf8");
    }
  }

  throw new Error(`${dir} is no longer watched.`);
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
        run("run-1", "failed", {
          error: { key: "cleanup-failed", path: ["installation"] },
        }),
      ),
    );

    const { exitCode, json } = await runJson(Unassociate, ["-y"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("cleanup-failed");
    expect(camsRequests).not.toContain(DELETE);
  });

  test("exits with 0 without asking when the workspace has no association", async () => {
    serveNoAssociation();

    const { exitCode, json } = await runJson(Unassociate);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "already-unassociated" });
    expect(camsRequests).toEqual([WORKSPACE]);
  });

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
    const recordDir = await mkdtemp(join(tmpdir(), "watcher-"));
    stubAioConfigEnv({
      AIO_LOG_LEVEL: "debug",
      CI: undefined,
      DEBUG: "1",
      WATCHER_RECORD: join(recordDir, "launch.json"),
    });
    serveAssociation();
    serve("post", "/uninstallation/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    serve("post", "/uninstallation", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );
    const launched = waitForFile(recordDir, "launch.json");

    const [, binary] = process.argv;
    process.argv[1] = RECORD_LAUNCH;
    const { exitCode, json } = await runJson(Unassociate, [
      "-y",
      "--no-follow",
    ]).finally(() => {
      process.argv[1] = binary;
    });

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "started",
      run: run("run-1", "pending"),
      watcherLog: expect.stringMatching(WATCHER_LOG),
    });
    expect(camsRequests).toEqual([WORKSPACE, PREVIEW, START]);
    const { args, env } = JSON.parse(await launched);
    expect({
      args,
      env: { AIO_LOG_LEVEL: env.AIO_LOG_LEVEL, CI: env.CI, DEBUG: env.DEBUG },
    }).toEqual({
      args: ["commerce", "app", "watch", "uninstall", "run-1"],
      env: { AIO_LOG_LEVEL: undefined, CI: "true", DEBUG: undefined },
    });
  });
});

describe("aio commerce app unassociate status", () => {
  test("reports the workspace as unassociated once the association is gone", async () => {
    serveNoAssociation();

    const { exitCode, json } = await runJson(UnassociateStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "unassociated" });
  });
});
