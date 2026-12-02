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

import Install from "#commands/commerce/app/install";
import InstallPreview from "#commands/commerce/app/install/preview";
import InstallStatus from "#commands/commerce/app/install/status";
import {
  camsRequests,
  extension,
  planPreview,
  problem,
  run,
  serve,
  serveAssociation,
  setupCamsTest,
} from "#test/fixtures/cams";
import { runCommand } from "#test/fixtures/run-command";

import type { Command } from "@oclif/core";

setupCamsTest();

async function runJson(command: typeof Command, argv: string[] = []) {
  const result = await runCommand(command, ["--json", ...argv]);
  return { ...result, json: JSON.parse(result.stdout) };
}

const BLOCKING_ISSUE = {
  blocking: true,
  code: "missing-scope",
  domain: "eventing",
  message: "A scope is missing.",
};

describe("aio commerce app install preview", () => {
  test.each([
    {
      answer: () => HttpResponse.json(planPreview("plan-1")),
      exitCode: 0,
      json: { kind: "planned", preview: planPreview("plan-1") },
      name: "a plan",
    },
    {
      answer: () => problem("plan-blocked", { issues: [BLOCKING_ISSUE] }),
      exitCode: 1,
      json: {
        error: {
          code: "plan-blocked",
          hint: "- A scope is missing.",
          message: "Refused: plan-blocked",
        },
      },
      name: "a blocked plan",
    },
  ])("exits with $exitCode for $name", async ({ answer, exitCode, json }) => {
    serveAssociation();
    serve("post", "/installation/preview", answer);

    const result = await runJson(InstallPreview);

    expect(result.exitCode).toBe(exitCode);
    expect(result.json).toEqual(json);
  });
});

describe("aio commerce app install", () => {
  test("starts the plan of a new preview", async () => {
    serveAssociation();
    serve("post", "/installation/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    let body: unknown;
    serve("post", "/installation", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(run("run-1", "pending"), { status: 202 });
    });

    const { exitCode, json } = await runJson(Install);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "started", run: run("run-1", "pending") });
    expect(body).toEqual({ planId: "plan-1" });
  });

  test("prints the plan, the started run and how to follow it", async () => {
    serveAssociation();
    serve("post", "/installation/preview", () =>
      HttpResponse.json(planPreview("plan-1")),
    );
    serve("post", "/installation", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );

    const { exitCode, stdout } = await runCommand(Install);

    expect(exitCode).toBe(0);
    expect(stdout).toContain("Plan plan-1: install, 1.0.0.");
    expect(stdout).toContain("The installation run run-1 is pending.");
    expect(stdout).toContain(
      "Follow it with `aio commerce app install status run-1 --follow`.",
    );
  });

  test("starts PLAN-ID without a new preview", async () => {
    serveAssociation();
    serve("post", "/installation", () =>
      HttpResponse.json(run("run-1", "pending"), { status: 202 }),
    );

    const { exitCode } = await runJson(Install, ["plan-7"]);

    expect(exitCode).toBe(0);
    expect(camsRequests).not.toContain(
      "POST /v1/extensions/ext-1/installation/preview",
    );
  });

  test("starts without a plan when the app has none", async () => {
    serveAssociation();
    serve(
      "post",
      "/installation/preview",
      () => new HttpResponse(null, { status: 204 }),
    );
    let body = "";
    serve("post", "/installation", async ({ request }) => {
      body = await request.text();
      return HttpResponse.json(
        { installation: run("run-1", "pending") },
        { status: 202 },
      );
    });

    const { exitCode, json } = await runJson(Install);

    expect(exitCode).toBe(0);
    expect(json.run.id).toBe("run-1");
    expect(body).toBe("");
  });

  test.each([
    {
      answer: () =>
        problem("in-progress", { attempt: run("run-2", "in-progress") }),
      name: "the run the refusal names",
    },
    {
      answer: () => problem("in-progress"),
      name: "the newest run in the status history",
    },
  ])("adopts $name when an installation is in progress", async ({ answer }) => {
    serveAssociation();
    serve("post", "/installation/preview", answer);
    serve("get", "", () =>
      HttpResponse.json(
        extension("INSTALLING", [
          { attemptId: "run-1", seq: 1, status: "INSTALLING" },
          { attemptId: "run-1", seq: 2, status: "PARTIALLY_INSTALLED" },
          { attemptId: "run-2", seq: 3, status: "INSTALLING" },
        ]),
      ),
    );
    serve("get", "/installation/run-2", () =>
      HttpResponse.json(run("run-2", "in-progress")),
    );

    const { exitCode, json } = await runJson(Install);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "in-progress",
      run: run("run-2", "in-progress"),
    });
  });

  test.each([
    {
      currentStatus: "UPGRADE_AVAILABLE",
      exitCode: 0,
      json: { kind: "already-installed", status: "UPGRADE_AVAILABLE" },
    },
    {
      currentStatus: "UPGRADE_FAILED",
      exitCode: 1,
      json: {
        error: {
          code: "not-installable",
          hint: "Run `aio commerce app doctor` to see what the app needs.",
          message: "Refused: not-installable. Its status is UPGRADE_FAILED.",
        },
      },
    },
    {
      currentStatus: "UNASSOCIATED",
      exitCode: 1,
      json: {
        error: {
          code: "not-installable",
          hint: "Run `aio commerce app doctor` to see what the app needs.",
          message: "Refused: not-installable. Its status is UNASSOCIATED.",
        },
      },
    },
  ])(
    "exits with $exitCode when CAMS refuses with not-installable and the app is $currentStatus",
    async ({ currentStatus, exitCode, json }) => {
      serveAssociation();
      serve("post", "/installation", () => problem("not-installable"));
      serve("get", "", () => HttpResponse.json(extension(currentStatus)));

      const result = await runJson(Install, ["plan-1"]);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json).toEqual(json);
    },
  );

  test("exits with 1 when the run in progress is gone from an older app", async () => {
    serveAssociation();
    serve("post", "/installation/preview", () => problem("in-progress"));
    serve("get", "", () =>
      HttpResponse.json(
        extension("INSTALLING", [
          { attemptId: "run-2", seq: 1, status: "INSTALLING" },
        ]),
      ),
    );
    serve("get", "/installation/run-2", () =>
      problem("attempt-not-found", {}, 404),
    );

    const { exitCode, json } = await runJson(Install);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("in-progress");
  });

  test("exits with 1 and says to preview again when the plan is stale", async () => {
    serveAssociation();
    serve("post", "/installation", () => problem("stale-plan"));

    const { exitCode, json } = await runJson(Install, ["plan-1"]);

    expect(exitCode).toBe(1);
    expect(json.error).toEqual({
      code: "stale-plan",
      hint: "Run `aio commerce app install preview` again and start the new plan.",
      message: "Refused: stale-plan",
    });
  });
});

describe("aio commerce app install status", () => {
  test("exits with 3 when the app never ran an installation", async () => {
    serveAssociation();
    serve("get", "", () => HttpResponse.json(extension("ASSOCIATED")));

    const { exitCode, json } = await runJson(InstallStatus);

    expect(exitCode).toBe(3);
    expect(json.error.code).toBe("run-not-found");
  });
});
