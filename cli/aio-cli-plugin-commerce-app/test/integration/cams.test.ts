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

import { HttpResponse, http } from "msw";
import { describe, expect, test, vi } from "vitest";

import InstallStatus from "#commands/commerce/app/install/status";
import {
  camsRequests,
  camsServer,
  INSTANCE_URL,
  ORG_ID,
  problem,
  projectDir,
  run,
  serve,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
  TOKEN,
} from "#test/fixtures/cams";
import { writeProjectFiles } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

setupCamsTest();

/** The run's status and its step's status on the first poll, then on the second. */
const STEP_CHANGES =
  /run-1.*pending.*\n.*Events: pending\n.*run-1.*succeeded.*\n.*Events: succeeded\n/u;

/** The HTTP status of a failed sync and the count of retries so far. */
const RETRY = /503.*1\/10/u;

/** A hint of one line that names the status command of run-1. */
const ONE_LINE_STATUS_HINT =
  /^[^\n]*aio commerce app install status run-1[^\n]*$/u;

/** Runs `aio commerce app install status run-1` with `argv` and parses its `--json` output. */
async function installStatus(argv: string[] = []) {
  const result = await runCommand(InstallStatus, ["run-1", "--json", ...argv]);
  return {
    ...result,
    json: result.stdout ? JSON.parse(result.stdout) : undefined,
  };
}

describe("the commands that call CAMS", () => {
  test("send the login token, the workspace's org and the associated instance", async () => {
    serveAssociation();
    let headers = new Headers();
    serve("get", "/installation/run-1", ({ request }) => {
      ({ headers } = request);
      return HttpResponse.json(run("run-1", "in-progress"));
    });

    const { exitCode, json } = await installStatus();

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "in-progress",
      run: run("run-1", "in-progress"),
    });
    expect(Object.fromEntries(headers)).toMatchObject({
      authorization: `Bearer ${TOKEN}`,
      "x-ac-env": "paas",
      "x-ac-url": INSTANCE_URL,
      "x-org-id": ORG_ID,
    });
  });

  test("read the workspace from the .aio file at the project root, from a subfolder", async () => {
    stubAioConfigEnv({
      AIO_PROJECT_ID: undefined,
      AIO_PROJECT_ORG_IMS__ORG__ID: undefined,
      AIO_PROJECT_WORKSPACE_ID: undefined,
    });
    await writeProjectFiles(projectDir, {
      ".aio": [
        "{",
        '  "project": {',
        '    "id": "project-1",',
        '    "org": { "ims_org_id": "org-2@AdobeOrg" },',
        '    "workspace": { "id": "ws-1" }',
        "  }",
        "}",
        "",
      ].join("\n"),
    });
    serveAssociation();
    let orgId: string | null = null;
    serve("get", "/installation/run-1", ({ request }) => {
      orgId = request.headers.get("x-org-id");
      return HttpResponse.json(run("run-1", "succeeded"));
    });

    const { exitCode } = await installStatus();

    expect(exitCode).toBe(0);
    expect(orgId).toBe("org-2@AdobeOrg");
  });

  test("call the stage service when aio's cli.env is stage", async () => {
    stubAioConfigEnv({ AIO_CLI_ENV: "stage" });
    camsServer.use(
      http.get(
        "https://app-management-stage.api.commerce.adobe.com/v1/workspaces/ws-1/extensions",
        () => HttpResponse.json([]),
      ),
    );

    const { json } = await installStatus();

    expect(json.error.code).toBe("not-associated");
  });

  test.each([
    {
      env: { AIO_PROJECT_ID: undefined },
      error: { code: "workspace-not-selected" },
      name: "no workspace is selected",
    },
    {
      env: { AIO_IMS_CONTEXTS_CLI_ACCESS__TOKEN_TOKEN: undefined },
      error: {
        code: "not-logged-in",
        hint: expect.stringContaining("adobe/aio-apps-action"),
      },
      name: "aio is not logged in in CI",
    },
  ])("exit with 1 when $name", async ({ env, error }) => {
    stubAioConfigEnv(env);
    serveAssociation();

    const { exitCode, json } = await installStatus();

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject(error);
  });

  test("exit with 1 when the workspace is not associated", async () => {
    serveNoAssociation();

    const { exitCode, json } = await installStatus();

    expect(exitCode).toBe(1);
    expect(json.error).toEqual({
      code: "not-associated",
      hint: expect.stringContaining("aio commerce app associate"),
      message: expect.any(String),
    });
  });

  test.each([
    { error: undefined, exitCode: 0, instance: `${INSTANCE_URL}/` },
    {
      error: expect.objectContaining({ code: "instance-mismatch" }),
      exitCode: 1,
      instance: "https://other.example.com",
    },
    {
      error: expect.objectContaining({ code: "invalid-usage" }),
      exitCode: 2,
      instance: "commerce.example.com",
    },
  ])(
    "accept --instance only for the associated instance ($instance)",
    async ({ error, exitCode, instance }) => {
      serveAssociation();
      serve("get", "/installation/run-1", () =>
        HttpResponse.json(run("run-1", "succeeded")),
      );

      const result = await installStatus(["--instance", instance]);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json.error).toEqual(error);
    },
  );

  test.each([
    {
      answer: () =>
        problem("commerce-access-denied", { detail: "No access." }, 403),
      error: {
        code: "commerce-access-denied",
        hint: expect.any(String),
        message: "No access.",
      },
      exitCode: 1,
    },
    {
      answer: () => problem("attempt-not-found", { detail: "No run." }, 404),
      error: { code: "attempt-not-found", message: "No run." },
      exitCode: 3,
    },
  ])(
    "pass the code of a CAMS failure through and exit with $exitCode",
    async ({ answer, error, exitCode }) => {
      serveAssociation();
      serve("get", "/installation/run-1", answer);

      const result = await installStatus();

      expect(result.exitCode).toBe(exitCode);
      expect(result.json).toEqual({ error });
    },
  );
});

describe("--follow", () => {
  test("syncs the run until it succeeds", async () => {
    serveAssociation();
    serve("get", "/installation/run-1", () =>
      HttpResponse.json(run("run-1", "pending")),
    );
    serve("post", "/installation/run-1/sync", () =>
      HttpResponse.json(run("run-1", "succeeded")),
    );

    const { exitCode, json } = await installStatus(["--follow"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "succeeded", run: run("run-1", "succeeded") });
    expect(camsRequests).toContain(
      "POST /v1/extensions/ext-1/installation/run-1/sync",
    );
  });

  test("prints each change of the run and its steps without a terminal", async () => {
    const step = (status: string) => ({
      children: [],
      id: "events",
      meta: { label: "Events" },
      name: "events",
      path: ["events"],
      status,
    });
    serveAssociation();
    serve("get", "/installation/run-1", () =>
      HttpResponse.json(run("run-1", "pending", { step: step("pending") })),
    );
    serve("post", "/installation/run-1/sync", () =>
      HttpResponse.json(run("run-1", "succeeded", { step: step("succeeded") })),
    );

    const { exitCode, stdout } = await runCommand(InstallStatus, [
      "run-1",
      "--follow",
    ]);

    expect(exitCode).toBe(0);
    expect(stdout).toMatch(STEP_CHANGES);
  });

  test("prints each retry of a sync that can pass", async () => {
    serveAssociation();
    serve("get", "/installation/run-1", () =>
      HttpResponse.json(run("run-1", "pending")),
    );
    const answers = [
      () => problem("upstream-app", {}, 503),
      () => HttpResponse.json(run("run-1", "succeeded")),
    ];
    serve("post", "/installation/run-1/sync", () => answers.shift()?.());

    const { exitCode, stdout } = await runCommand(InstallStatus, [
      "run-1",
      "--follow",
    ]);

    expect(exitCode).toBe(0);
    expect(stdout).toMatch(RETRY);
  });

  test("prints the app's version when the run succeeds", async () => {
    serveAssociation();
    serve("get", "/installation/run-1", () =>
      HttpResponse.json(run("run-1", "pending")),
    );
    serve("post", "/installation/run-1/sync", () =>
      HttpResponse.json(
        run("run-1", "succeeded", {
          result: { appVersion: "2.0.0", snapshotId: "snapshot-1" },
        }),
      ),
    );

    const { exitCode, stdout } = await runCommand(InstallStatus, [
      "run-1",
      "--follow",
    ]);

    expect(exitCode).toBe(0);
    expect(stdout).toContain("2.0.0");
  });

  test.each([
    {
      expected: {
        hint: "A provider is missing.",
        message: expect.stringContaining("run-1"),
      },
      message: "A provider is missing.",
    },
    {
      expected: { message: expect.stringContaining("events-failed") },
      message: null,
    },
  ])(
    "exits with 1 and the run's error when the run fails (message $message)",
    async ({ expected, message }) => {
      serveAssociation();
      serve("get", "/installation/run-1", () =>
        HttpResponse.json(run("run-1", "pending")),
      );
      serve("post", "/installation/run-1/sync", () =>
        HttpResponse.json(
          run("run-1", "failed", {
            error: {
              key: "events-failed",
              message,
              path: ["installation", "events"],
            },
          }),
        ),
      );

      const { exitCode, json } = await installStatus(["--follow"]);

      expect(exitCode).toBe(1);
      expect(json).toEqual({ error: { code: "events-failed", ...expected } });
    },
  );

  test.each([
    {
      answer: () =>
        problem("commerce-access-denied", { detail: "No access." }, 403),
      error: {
        code: "commerce-access-denied",
        hint: expect.stringContaining("aio commerce app install status run-1"),
        message: "No access.",
      },
    },
    {
      answer: () => problem("upstream-app", {}, 503),
      error: {
        code: "upstream-app",
        hint: expect.stringMatching(ONE_LINE_STATUS_HINT),
        message: expect.stringContaining("run-1"),
      },
    },
  ])(
    "passes the code of a CAMS failure while following through and names the status command ($error.code)",
    async ({ answer, error }) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        serveAssociation();
        serve("get", "/installation/run-1", () =>
          HttpResponse.json(run("run-1", "pending")),
        );
        serve("post", "/installation/run-1/sync", answer);

        let settled = false;
        const result = installStatus(["--follow"]).finally(() => {
          settled = true;
        });

        // Small steps, so the clock doesn't reach --timeout while the command waits for msw.
        while (!settled) {
          // biome-ignore lint/performance/noAwaitInLoops: Each step lets the command reach its next wait.
          await vi.advanceTimersByTimeAsync(100);
        }

        const { exitCode, json } = await result;

        expect(exitCode).toBe(1);
        expect(json).toEqual({ error });
      } finally {
        vi.useRealTimers();
      }
    },
  );

  test("exits with 4 and the latest state when the timeout passes", async () => {
    serveAssociation();
    serve("get", "/installation/run-1", () =>
      HttpResponse.json(run("run-1", "pending")),
    );
    serve("post", "/installation/run-1/sync", () =>
      HttpResponse.json(run("run-1", "in-progress")),
    );

    const { exitCode, json } = await installStatus([
      "--follow",
      "--timeout",
      "1s",
    ]);

    expect(exitCode).toBe(4);
    expect(json).toEqual({
      kind: "in-progress",
      run: run("run-1", "in-progress"),
    });
  });

  test("exits with 130 and prints the run id on stderr on Ctrl-C", async () => {
    serveAssociation();
    serve("get", "/installation/run-1", () =>
      HttpResponse.json(run("run-1", "pending")),
    );
    serve("post", "/installation/run-1/sync", () => {
      process.emit("SIGINT");
      return HttpResponse.json(run("run-1", "in-progress"));
    });

    const { exitCode, stderr, stdout } = await installStatus(["--follow"]);

    expect(exitCode).toBe(130);
    expect(stdout).toBe("");
    expect(stderr).toContain("run-1");
  });
});
