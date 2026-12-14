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
  SAMPLE_PLAN_PREVIEW,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

import Unassociate from "#commands/app/unassociate/index";
import UnassociateStatus from "#commands/app/unassociate/status/index";
import {
  ASSOCIATED_TARGET,
  extension,
  INSTANCE_URL,
  ORG_ID,
  run,
} from "#test/fixtures/cams";
import { runCommand, runJson } from "#test/fixtures/run-command";
import { isProcessRunning, withWatcher } from "#test/fixtures/watcher";
import {
  bindProject,
  camsRequests,
  camsServer,
  readBinding,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
} from "#test/setup/cams";

const cams = setupCamsTest();

const EXTENSION_PATH = "/v1/extensions/ext-1";
const PREVIEW_PATH = "/v1/extensions/ext-1/uninstallation/preview";
const START_PATH = "/v1/extensions/ext-1/uninstallation";
const SYNC_PATH = "/v1/extensions/ext-1/uninstallation/run-1/sync";

const WORKSPACE = "GET /v1/workspaces/ws-1/extensions";
const PREVIEW = `POST ${PREVIEW_PATH}`;
const START = `POST ${START_PATH}`;
const SYNC = `POST ${SYNC_PATH}`;
const DELETE = `DELETE ${EXTENSION_PATH}`;
const WATCHER_LOG = /aio-commerce-app-uninstall-run-1-\d+\.log$/u;

const UNASSOCIATED = {
  appCleanup: "DONE",
  extension: extension("UNASSOCIATED"),
};

function serveDeletion() {
  camsServer.use(
    createCamsHandler("delete", EXTENSION_PATH, () =>
      HttpResponse.json(UNASSOCIATED),
    ),
  );
}

/** Answers the preview with a plan and its start with the pending run `run-1`. */
function servePlannedStart() {
  camsServer.use(
    createCamsHandler("post", PREVIEW_PATH, () =>
      HttpResponse.json(SAMPLE_PLAN_PREVIEW),
    ),
    createCamsHandler("post", START_PATH, () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    ),
  );
}

describe("aio commerce app unassociate", () => {
  test("uninstalls with the previewed plan, follows the run, then removes the association and the binding", async () => {
    await bindProject(cams.projectDir);
    serveAssociation();
    servePlannedStart();
    camsServer.use(
      createCamsHandler("post", SYNC_PATH, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );
    serveDeletion();

    const { exitCode, json } = await runJson(Unassociate, ["-y"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      appCleanup: "DONE",
      extensionId: "ext-1",
      outcome: "unassociated",
      run: run("run-1", "succeeded"),
      target: ASSOCIATED_TARGET,
    });
    expect(camsRequests).toEqual([WORKSPACE, PREVIEW, START, SYNC, DELETE]);
    expect(readBinding(cams.projectDir)).toBeUndefined();
  });

  test("prints only the run id on stdout off a terminal once it followed the run", async () => {
    serveAssociation();
    servePlannedStart();
    camsServer.use(
      createCamsHandler("post", SYNC_PATH, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );
    serveDeletion();

    const { exitCode, stdout } = await runCommand(Unassociate, ["-y"]);

    expect(exitCode).toBe(0);
    expect(stdout).toBe("run-1\n");
  });

  test.each([
    {
      name: "the preview has no plan",
      previewAnswer: () => new HttpResponse(null, { status: 204 }),
      requests: [WORKSPACE, PREVIEW, START, DELETE],
      serveStart: () => {
        camsServer.use(
          createCamsHandler("post", START_PATH, () =>
            HttpResponse.json({ extension: extension("UNINSTALLED") }),
          ),
        );
      },
    },
    {
      name: "the start with a plan finds nothing to uninstall",
      previewAnswer: () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
      requests: [WORKSPACE, PREVIEW, START, START, DELETE],
      serveStart: () => {
        // msw tries a call's handlers in order: the start with the plan is refused once.
        camsServer.use(
          createCamsHandler(
            "post",
            START_PATH,
            () => createCamsProblem("nothing-to-uninstall"),
            {
              once: true,
            },
          ),
          createCamsHandler("post", START_PATH, () =>
            HttpResponse.json({ extension: extension("UNINSTALLED") }),
          ),
        );
      },
    },
    {
      name: "the app is not installed",
      previewAnswer: () => new HttpResponse(null, { status: 204 }),
      requests: [WORKSPACE, PREVIEW, START, DELETE],
      serveStart: () => {
        camsServer.use(
          createCamsHandler("post", START_PATH, () =>
            createCamsProblem("not-installed"),
          ),
        );
      },
    },
  ])(
    "uninstalls without a plan and removes the association when $name",
    async ({ previewAnswer, requests, serveStart }) => {
      serveAssociation();
      camsServer.use(createCamsHandler("post", PREVIEW_PATH, previewAnswer));
      serveStart();
      serveDeletion();

      const { exitCode, json } = await runJson(Unassociate, ["-y"]);

      expect(exitCode).toBe(0);
      expect(json.outcome).toBe("unassociated");
      expect(camsRequests).toEqual(requests);
    },
  );

  test("exits with 1 and keeps the association and the binding when the uninstallation fails", async () => {
    await bindProject(cams.projectDir);
    serveAssociation();
    servePlannedStart();
    camsServer.use(
      createCamsHandler("post", SYNC_PATH, () =>
        HttpResponse.json(
          run("run-1", "failed", {
            error: { key: "cleanup-failed", path: ["installation"] },
          }),
        ),
      ),
    );

    const { exitCode, json } = await runJson(Unassociate, ["-y"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("run-failed");
    expect(json.error.details.error.key).toBe("cleanup-failed");
    expect(camsRequests).not.toContain(DELETE);
    expect(readBinding(cams.projectDir)).toBe(INSTANCE_URL);
  });

  test("starts --plan without a preview and without -y when there is no terminal", async () => {
    serveAssociation();
    let body: unknown;
    camsServer.use(
      createCamsHandler("post", START_PATH, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(run("run-1", "succeeded"), { status: 202 });
      }),
    );
    serveDeletion();

    const { exitCode, json } = await runJson(Unassociate, ["--plan", "plan-3"]);

    expect(exitCode).toBe(0);
    expect(json.outcome).toBe("unassociated");
    expect(body).toEqual({ planId: "plan-3" });
    expect(camsRequests).toEqual([WORKSPACE, START, DELETE]);
  });

  test("exits with 1 and association-not-removed when the uninstallation succeeds and the removal fails", async () => {
    serveAssociation();
    servePlannedStart();
    camsServer.use(
      createCamsHandler("post", SYNC_PATH, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
      createCamsHandler("delete", EXTENSION_PATH, () =>
        createCamsProblem("upstream-unavailable", { retryable: false }, 503),
      ),
    );

    const { exitCode, json } = await runJson(Unassociate, ["-y"]);

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject({
      code: "association-not-removed",
      details: {
        extensionId: "ext-1",
        runId: "run-1",
        service: { code: "upstream-unavailable" },
      },
      next: [
        {
          argv: ["aio", "commerce", "app", "unassociate", "--yes"],
          command: "aio commerce app unassociate --yes",
        },
      ],
    });
  });

  test("exits with 0 without asking when the workspace has no association", async () => {
    serveNoAssociation();

    const { exitCode, json } = await runJson(Unassociate);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      outcome: "unchanged",
      target: {
        instance: null,
        org: ORG_ID,
        workspace: { id: "ws-1", name: "Stage" },
      },
    });
    expect(camsRequests).toEqual([WORKSPACE]);
  });

  test("exits with 2 without -y when there is no terminal to confirm in", async () => {
    serveAssociation();

    const { exitCode, json } = await runJson(Unassociate);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("confirmation-required");
    expect(json.error.next).toContainEqual({
      argv: ["aio", "commerce", "app", "unassociate", "--plan", "<PLAN_ID>"],
      command: "aio commerce app unassociate --plan <PLAN_ID>",
    });
    expect(camsRequests).toEqual([WORKSPACE]);
  });

  test("--no-follow leaves the run and the association to the watcher", async () => {
    await withWatcher(cams.projectDir, async ({ waitForLaunch }) => {
      vi.stubEnv("AIO_LOG_LEVEL", "debug");
      vi.stubEnv("DEBUG", "1");
      serveAssociation();
      servePlannedStart();

      const { exitCode, json } = await runJson(Unassociate, [
        "-y",
        "--no-follow",
      ]);

      expect(exitCode).toBe(0);
      expect(json).toEqual({
        outcome: "started",
        run: run("run-1", "pending"),
        target: ASSOCIATED_TARGET,
        watcherLog: expect.stringMatching(WATCHER_LOG),
      });
      expect(camsRequests).toEqual([WORKSPACE, PREVIEW, START]);
      const { args, env, pid } = await waitForLaunch();
      expect(args).toEqual([
        "commerce",
        "app",
        "watch",
        "uninstall",
        "run-1",
        "--workspace",
        "ws-1",
      ]);
      expect(env).toMatchObject({ CI: "true" });
      expect(env).not.toHaveProperty("AIO_LOG_LEVEL");
      expect(env).not.toHaveProperty("DEBUG");
      expect(isProcessRunning(pid)).toBe(true);
    });
  });

  test("cancels the watcher after the uninstallation succeeds and the association is removed", async () => {
    await withWatcher(cams.projectDir, async ({ waitForLaunch }) => {
      serveAssociation();
      servePlannedStart();
      camsServer.use(
        createCamsHandler("post", SYNC_PATH, async () => {
          await waitForLaunch();
          return HttpResponse.json(run("run-1", "succeeded"));
        }),
      );
      serveDeletion();

      const { exitCode, json } = await runJson(Unassociate, ["-y"]);
      const { pid } = await waitForLaunch();

      expect(exitCode).toBe(0);
      expect(json).toEqual({
        appCleanup: "DONE",
        extensionId: "ext-1",
        outcome: "unassociated",
        run: run("run-1", "succeeded"),
        target: ASSOCIATED_TARGET,
      });
      await vi.waitFor(() => {
        expect(isProcessRunning(pid)).toBe(false);
      });
    });
  });
});

describe("aio commerce app unassociate status", () => {
  test("reads a run by id from the association that unassociate removed", async () => {
    camsServer.use(
      createCamsHandler("get", "/v1/workspaces/ws-1/extensions", () =>
        HttpResponse.json([extension("UNASSOCIATED")]),
      ),
      createCamsHandler(
        "get",
        "/v1/extensions/ext-1/uninstallation/run-1",
        () => HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, json } = await runJson(UnassociateStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      run: run("run-1", "succeeded"),
      target: ASSOCIATED_TARGET,
    });
  });

  test("reads the newest uninstallation run of the workspace's removed associations", async () => {
    const removed = (id: string, attemptId: string) => ({
      ...extension("UNASSOCIATED", [
        { attemptId, seq: 1, status: "UNINSTALLING" },
      ]),
      id,
    });

    camsServer.use(
      createCamsHandler("get", "/v1/workspaces/ws-1/extensions", () =>
        HttpResponse.json([
          removed("ext-0", "run-0"),
          removed("ext-1", "run-1"),
        ]),
      ),
      createCamsHandler("get", "/v1/extensions/ext-0", () =>
        HttpResponse.json(removed("ext-0", "run-0")),
      ),
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(removed("ext-1", "run-1")),
      ),
      createCamsHandler(
        "get",
        "/v1/extensions/ext-0/uninstallation/run-0",
        () =>
          HttpResponse.json(
            run("run-0", "succeeded", { startedAt: "2026-01-01T00:00:00Z" }),
          ),
      ),
      createCamsHandler(
        "get",
        "/v1/extensions/ext-1/uninstallation/run-1",
        () =>
          HttpResponse.json(
            run("run-1", "succeeded", { startedAt: "2026-01-02T00:00:00Z" }),
          ),
      ),
    );

    const { exitCode, json } = await runJson(UnassociateStatus);

    expect(exitCode).toBe(0);
    expect(json.run.id).toBe("run-1");
  });

  test("exits with 1 and not-associated when the workspace has no association, removed or not", async () => {
    serveNoAssociation();

    const { exitCode, json } = await runJson(UnassociateStatus, ["run-1"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("not-associated");
  });
});
