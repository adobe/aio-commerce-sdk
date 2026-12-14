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
  SAMPLE_BLOCKING_ISSUE,
  SAMPLE_PLAN_PREVIEW,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

import Install from "#commands/app/install/index";
import InstallPreview from "#commands/app/install/preview/index";
import InstallStatus from "#commands/app/install/status/index";
import { ASSOCIATED_TARGET, extension, run } from "#test/fixtures/cams";
import { runCommand, runJson } from "#test/fixtures/run-command";
import { isProcessRunning, withWatcher } from "#test/fixtures/watcher";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  setupCamsTest,
} from "#test/setup/cams";

const cams = setupCamsTest();

describe("aio commerce app install preview", () => {
  test.each([
    {
      answer: () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
      exitCode: 0,
      json: {
        kind: "planned",
        preview: SAMPLE_PLAN_PREVIEW,
      },
      name: "a plan",
    },
    {
      answer: () =>
        createCamsProblem("plan-blocked", { issues: [SAMPLE_BLOCKING_ISSUE] }),
      exitCode: 1,
      json: {
        error: {
          code: "plan-blocked",
          hint: expect.stringContaining(SAMPLE_BLOCKING_ISSUE.message),
          message: expect.any(String),
          next: [],
          retryable: false,
        },
      },
      name: "a blocked plan",
    },
  ])("exits with $exitCode for $name", async ({ answer, exitCode, json }) => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        answer,
      ),
    );

    const result = await runJson(InstallPreview);

    expect(result.exitCode).toBe(exitCode);
    expect(result.json).toEqual(json);
  });

  test("prints only the plan id on stdout off a terminal, and the command that starts the plan", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
      ),
    );

    const { exitCode, stderr, stdout } = await runCommand(InstallPreview);

    expect(exitCode).toBe(0);
    expect(stdout).toBe("plan-1\n");
    expect(stderr).toContain("aio commerce app install --plan plan-1");
  });
});

describe("aio commerce app install", () => {
  test("starts the plan of a new preview", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
      ),
    );
    let body: unknown;
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation",
        async ({ request }) => {
          body = await request.json();
          return HttpResponse.json(run("run-1", "pending"), { status: 202 });
        },
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      outcome: "started",
      run: run("run-1", "pending"),
      target: ASSOCIATED_TARGET,
    });
    expect(body).toEqual({ planId: "plan-1" });
  });

  test("prints the plan, the started run and how to follow it", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
      ),
      createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
        HttpResponse.json(run("run-1", "pending"), { status: 202 }),
      ),
    );

    const { exitCode, stderr, stdout } = await runCommand(Install, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(stderr).toContain("plan-1");
    expect(stdout).toBe("run-1\n");
    expect(stderr).toContain("aio commerce app install status run-1 --follow");
  });

  test("stops before the start when an issue blocks the plan", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () =>
          HttpResponse.json({
            ...SAMPLE_PLAN_PREVIEW,
            plan: {
              ...SAMPLE_PLAN_PREVIEW.plan,
              issues: [SAMPLE_BLOCKING_ISSUE],
            },
          }),
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("plan-blocked");
    expect(camsRequests).not.toContain(
      "POST /v1/extensions/ext-1/installation",
    );
  });

  test("exits with 2 before a preview without -y when there is no terminal to confirm in", async () => {
    serveAssociation();

    const { exitCode, json } = await runJson(Install);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("confirmation-required");
    expect(json.error.next).toContainEqual({
      argv: ["aio", "commerce", "app", "install", "--plan", "<PLAN_ID>"],
      command: "aio commerce app install --plan <PLAN_ID>",
    });
    expect(camsRequests).not.toContain(
      "POST /v1/extensions/ext-1/installation/preview",
    );
  });

  test("starts --plan without a new preview", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
        HttpResponse.json(run("run-1", "pending"), { status: 202 }),
      ),
    );

    const { exitCode } = await runJson(Install, ["--plan", "plan-7"]);

    expect(exitCode).toBe(0);
    expect(camsRequests).not.toContain(
      "POST /v1/extensions/ext-1/installation/preview",
    );
  });

  test("starts without a plan when the app has none", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    let body = "";
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation",
        async ({ request }) => {
          body = await request.text();
          return HttpResponse.json(
            { installation: run("run-1", "pending") },
            { status: 202 },
          );
        },
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json.run.id).toBe("run-1");
    expect(body).toBe("");
  });

  test("exits with 0 and outcome installed when a start without a plan has nothing to run", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () => new HttpResponse(null, { status: 204 }),
      ),
      createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
        HttpResponse.json(extension("INSTALLED")),
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json.outcome).toBe("installed");
  });

  test("cancels the watcher and omits watcherLog when --follow finishes", async () => {
    await withWatcher(cams.projectDir, async ({ waitForLaunch }) => {
      serveAssociation();
      camsServer.use(
        createCamsHandler(
          "post",
          "/v1/extensions/ext-1/installation/preview",
          () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
        ),
        createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
          HttpResponse.json(run("run-1", "pending"), { status: 202 }),
        ),
        createCamsHandler(
          "post",
          "/v1/extensions/ext-1/installation/run-1/sync",
          async () => {
            await waitForLaunch();
            return HttpResponse.json(run("run-1", "succeeded"));
          },
        ),
      );

      const { exitCode, json } = await runJson(Install, ["--yes", "--follow"]);
      const { pid } = await waitForLaunch();

      expect(exitCode).toBe(0);
      expect(json).toEqual({
        outcome: "started",
        run: run("run-1", "succeeded"),
        target: ASSOCIATED_TARGET,
        timedOut: false,
      });
      await vi.waitFor(() => {
        expect(isProcessRunning(pid)).toBe(false);
      });
    });
  });

  test("cancels the watcher when --follow ends with run-failed", async () => {
    await withWatcher(cams.projectDir, async ({ waitForLaunch }) => {
      serveAssociation();
      camsServer.use(
        createCamsHandler(
          "post",
          "/v1/extensions/ext-1/installation/preview",
          () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
        ),
        createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
          HttpResponse.json(run("run-1", "pending"), { status: 202 }),
        ),
        createCamsHandler(
          "post",
          "/v1/extensions/ext-1/installation/run-1/sync",
          async () => {
            await waitForLaunch();
            return HttpResponse.json(
              run("run-1", "failed", {
                error: { key: "step-failed", path: ["installation"] },
              }),
            );
          },
        ),
      );

      const { exitCode, json } = await runJson(Install, ["--yes", "--follow"]);
      const { pid } = await waitForLaunch();

      expect(exitCode).toBe(1);
      expect(json.error.code).toBe("run-failed");
      await vi.waitFor(() => {
        expect(isProcessRunning(pid)).toBe(false);
      });
    });
  });

  test.each([
    {
      answer: () =>
        createCamsProblem("in-progress", {
          attempt: run("run-2", "in-progress"),
        }),
      name: "the run the refusal names",
    },
    {
      answer: () => createCamsProblem("in-progress"),
      name: "the newest run in the status history",
    },
  ])("adopts $name when an installation is in progress", async ({ answer }) => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        answer,
      ),
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(
          extension("INSTALLING", [
            { attemptId: "run-1", seq: 1, status: "INSTALLING" },
            { attemptId: "run-1", seq: 2, status: "PARTIALLY_INSTALLED" },
            { attemptId: "run-2", seq: 3, status: "INSTALLING" },
          ]),
        ),
      ),
      createCamsHandler("get", "/v1/extensions/ext-1/installation/run-2", () =>
        HttpResponse.json(run("run-2", "in-progress")),
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      outcome: "unchanged",
      run: run("run-2", "in-progress"),
      target: ASSOCIATED_TARGET,
    });
  });

  test.each([
    {
      currentStatus: "UPGRADE_AVAILABLE",
      exitCode: 0,
      json: {
        outcome: "unchanged",
        status: "UPGRADE_AVAILABLE",
        target: ASSOCIATED_TARGET,
      },
    },
    {
      currentStatus: "UPGRADE_FAILED",
      exitCode: 1,
      json: {
        error: {
          code: "not-installable",
          hint: expect.stringContaining("aio commerce app doctor"),
          message: expect.stringContaining("UPGRADE_FAILED"),
          next: [],
          retryable: false,
        },
      },
    },
    {
      currentStatus: "UNASSOCIATED",
      exitCode: 1,
      json: {
        error: {
          code: "not-installable",
          hint: expect.stringContaining("aio commerce app doctor"),
          message: expect.stringContaining("UNASSOCIATED"),
          next: [],
          retryable: false,
        },
      },
    },
  ] as const)(
    "exits with $exitCode when CAMS refuses with not-installable and the app is $currentStatus",
    async ({ currentStatus, exitCode, json }) => {
      serveAssociation();
      camsServer.use(
        createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
          createCamsProblem("not-installable"),
        ),
        createCamsHandler("get", "/v1/extensions/ext-1", () =>
          HttpResponse.json(extension(currentStatus)),
        ),
      );

      const result = await runJson(Install, ["--plan", "plan-1"]);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json).toEqual(json);
    },
  );

  test("exits with 1 and gives the command that follows the run when another operation is in progress", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () =>
          createCamsProblem("in-progress", {
            attempt: run("run-7", "pending", { operation: "upgrade" }),
          }),
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("in-progress");
    expect(json.error.next).toEqual([
      {
        argv: [
          "aio",
          "commerce",
          "app",
          "upgrade",
          "status",
          "run-7",
          "--follow",
        ],
        command: "aio commerce app upgrade status run-7 --follow",
      },
    ]);
  });

  test("exits with 1 when the run in progress is gone from an older app", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/preview",
        () => createCamsProblem("in-progress"),
      ),
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(
          extension("INSTALLING", [
            { attemptId: "run-2", seq: 1, status: "INSTALLING" },
          ]),
        ),
      ),
      createCamsHandler("get", "/v1/extensions/ext-1/installation/run-2", () =>
        createCamsProblem("attempt-not-found", {}, 404),
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("in-progress");
  });

  test("exits with 1 and says to preview again when the plan is stale", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/ext-1/installation", () =>
        createCamsProblem("stale-plan"),
      ),
    );

    const { exitCode, json } = await runJson(Install, ["--plan", "plan-1"]);

    expect(exitCode).toBe(1);
    expect(json.error).toEqual({
      code: "stale-plan",
      details: {
        service: {
          code: "stale-plan",
          message: expect.any(String),
          name: "Commerce App Management Service",
        },
      },
      hint: expect.stringContaining("aio commerce app install preview"),
      message: expect.any(String),
      next: [],
      retryable: false,
    });
  });
});

describe("aio commerce app install status", () => {
  test("exits with 3 when the app never ran an installation", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("get", "/v1/extensions/ext-1", () =>
        HttpResponse.json(extension("ASSOCIATED")),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus);

    expect(exitCode).toBe(3);
    expect(json.error.code).toBe("run-not-found");
  });

  test("exits with 3 and run-not-found, with CAMS's answer in its details, when CAMS has no such run", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/run-9/sync",
        () =>
          HttpResponse.json(
            { message: "Lifecycle attempt run-9 not found" },
            { status: 404 },
          ),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, ["run-9"]);

    expect(exitCode).toBe(3);
    expect(json.error).toMatchObject({
      code: "run-not-found",
      details: {
        service: {
          message: "Lifecycle attempt run-9 not found",
          name: "Commerce App Management Service",
        },
      },
    });
  });

  test("syncs a failed run once and exits with 0 with the run", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-1/installation/run-1/sync",
        () => HttpResponse.json(run("run-1", "failed")),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      run: run("run-1", "failed"),
      target: ASSOCIATED_TARGET,
    });
    expect(camsRequests).toContain(
      "POST /v1/extensions/ext-1/installation/run-1/sync",
    );
  });
});
