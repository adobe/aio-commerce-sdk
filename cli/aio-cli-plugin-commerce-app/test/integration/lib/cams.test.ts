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
  camsHandler,
  camsProblem,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import InstallStatus from "#commands/install/status";
import { INSTANCE_URL, ORG_ID, run, TOKEN } from "#test/fixtures/cams";
import { writeProjectFiles } from "#test/fixtures/project";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
} from "#test/setup/cams";

const cams = setupCamsTest();

const RUN = "/v1/extensions/ext-1/installation/run-1";
const SYNC = "/v1/extensions/ext-1/installation/run-1/sync";

/**
 * Advances the fake clock in small steps until `promise` settles, so the command reaches each of
 * its waits.
 */
async function settle<T>(promise: Promise<T>) {
  let settled = false;
  const result = promise.finally(() => {
    settled = true;
  });

  while (!settled) {
    // biome-ignore lint/performance/noAwaitInLoops: Each step lets the command reach its next wait.
    await vi.advanceTimersByTimeAsync(100);
  }

  return await result;
}

describe("the commands that call CAMS", () => {
  test("send the login token, the workspace's org and the associated instance", async () => {
    serveAssociation();
    let request: Request | undefined;
    camsServer.use(
      camsHandler("get", RUN, ({ request: received }) => {
        request = received;
        return HttpResponse.json(run("run-1", "in-progress"));
      }),
    );

    const { exitCode, json } = await runJson(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      kind: "in-progress",
      run: run("run-1", "in-progress"),
    });
    expect(request?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(request?.headers.get("x-ac-env")).toBe("paas");
    expect(request?.headers.get("x-ac-url")).toBe(INSTANCE_URL);
    expect(request?.headers.get("x-org-id")).toBe(ORG_ID);
  });

  test("read the workspace from the .aio file at the project root, from a subfolder", async () => {
    stubAioConfigEnv({
      AIO_PROJECT_ID: undefined,
      AIO_PROJECT_ORG_IMS__ORG__ID: undefined,
      AIO_PROJECT_WORKSPACE_ID: undefined,
    });
    await writeProjectFiles(cams.projectDir, {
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
    camsServer.use(
      camsHandler("get", RUN, ({ request }) => {
        orgId = request.headers.get("x-org-id");
        return HttpResponse.json(run("run-1", "succeeded"));
      }),
    );

    const { exitCode } = await runJson(InstallStatus, ["run-1"]);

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

    const { json } = await runJson(InstallStatus, ["run-1"]);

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

    const { exitCode, json } = await runJson(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject(error);
  });

  test("exit with 1 when the workspace is not associated", async () => {
    serveNoAssociation();

    const { exitCode, json } = await runJson(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(1);
    expect(json.error).toEqual({
      code: "not-associated",
      hint: expect.stringContaining("aio commerce app associate"),
      message: expect.any(String),
    });
  });

  test("accept --instance for the associated instance", async () => {
    serveAssociation();
    camsServer.use(
      camsHandler("get", RUN, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, [
      "run-1",
      "--instance",
      `${INSTANCE_URL}/`,
    ]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "succeeded", run: run("run-1", "succeeded") });
  });

  test.each([
    {
      code: "instance-mismatch",
      exitCode: 1,
      instance: "https://other.example.com",
    },
    { code: "invalid-usage", exitCode: 2, instance: "commerce.example.com" },
  ])(
    "refuse --instance for another instance ($instance)",
    async ({ code, exitCode, instance }) => {
      serveAssociation();

      const result = await runJson(InstallStatus, [
        "run-1",
        "--instance",
        instance,
      ]);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json.error.code).toBe(code);
    },
  );

  test.each([
    {
      answer: () =>
        camsProblem("commerce-access-denied", { detail: "No access." }, 403),
      error: {
        code: "commerce-access-denied",
        hint: expect.any(String),
        message: "No access.",
      },
      exitCode: 1,
    },
    {
      answer: () =>
        camsProblem("attempt-not-found", { detail: "No run." }, 404),
      error: { code: "attempt-not-found", message: "No run." },
      exitCode: 3,
    },
  ])(
    "pass the code of a CAMS failure through and exit with $exitCode",
    async ({ answer, error, exitCode }) => {
      serveAssociation();
      camsServer.use(camsHandler("get", RUN, answer));

      const result = await runJson(InstallStatus, ["run-1"]);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json).toEqual({ error });
    },
  );
});

describe("--follow", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    serveAssociation();
    camsServer.use(
      camsHandler("get", RUN, () => HttpResponse.json(run("run-1", "pending"))),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("syncs the run until it succeeds", async () => {
    camsServer.use(
      camsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(0);
    expect(json).toEqual({ kind: "succeeded", run: run("run-1", "succeeded") });
    expect(camsRequests).toContain(`POST ${SYNC}`);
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
    camsServer.use(
      camsHandler("get", RUN, () =>
        HttpResponse.json(run("run-1", "pending", { step: step("pending") })),
      ),
      camsHandler("post", SYNC, () =>
        HttpResponse.json(
          run("run-1", "succeeded", { step: step("succeeded") }),
        ),
      ),
    );

    const { exitCode, stdout } = await settle(
      runCommand(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(0);
    for (const fact of ["run-1", "Events", "pending", "succeeded"]) {
      expect(stdout).toContain(fact);
    }
  });

  test("prints each retry of a sync that can pass", async () => {
    // msw tries a call's handlers in order: the sync fails once, then succeeds.
    camsServer.use(
      camsHandler("post", SYNC, () => camsProblem("upstream-app", {}, 503), {
        once: true,
      }),
      camsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, stdout } = await settle(
      runCommand(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(0);
    expect(stdout).toContain("503");
    expect(stdout).toContain("1/10");
  });

  test("prints the app's version when the run succeeds", async () => {
    camsServer.use(
      camsHandler("post", SYNC, () =>
        HttpResponse.json(
          run("run-1", "succeeded", {
            result: { appVersion: "2.0.0", snapshotId: "snapshot-1" },
          }),
        ),
      ),
    );

    const { exitCode, stdout } = await settle(
      runCommand(InstallStatus, ["run-1", "--follow"]),
    );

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
      camsServer.use(
        camsHandler("post", SYNC, () =>
          HttpResponse.json(
            run("run-1", "failed", {
              error: {
                key: "events-failed",
                message,
                path: ["installation", "events"],
              },
            }),
          ),
        ),
      );

      const { exitCode, json } = await settle(
        runJson(InstallStatus, ["run-1", "--follow"]),
      );

      expect(exitCode).toBe(1);
      expect(json).toEqual({ error: { code: "events-failed", ...expected } });
    },
  );

  test("passes the code of a CAMS failure while following through and names the status command", async () => {
    camsServer.use(
      camsHandler("post", SYNC, () =>
        camsProblem("commerce-access-denied", { detail: "No access." }, 403),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(1);
    expect(json).toEqual({
      error: {
        code: "commerce-access-denied",
        hint: expect.stringContaining("aio commerce app install status run-1"),
        message: "No access.",
      },
    });
  });

  test("stops following after the failures in a row that can pass, with a one-line hint that names the status command", async () => {
    camsServer.use(
      camsHandler("post", SYNC, () => camsProblem("upstream-app", {}, 503)),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(1);
    expect(json).toEqual({
      error: {
        code: "upstream-app",
        hint: expect.stringContaining("aio commerce app install status run-1"),
        message: expect.stringContaining("run-1"),
      },
    });
    expect(json.error.hint).not.toContain("\n");
  });

  test("exits with 4 and the latest state when the timeout passes", async () => {
    camsServer.use(
      camsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "in-progress")),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow", "--timeout", "1s"]),
    );

    expect(exitCode).toBe(4);
    expect(json).toEqual({
      kind: "in-progress",
      run: run("run-1", "in-progress"),
    });
  });

  test("exits with 130 and prints the run id on stderr on Ctrl-C", async () => {
    camsServer.use(
      camsHandler("post", SYNC, () => {
        process.emit("SIGINT");
        return HttpResponse.json(run("run-1", "in-progress"));
      }),
    );

    const { exitCode, stderr, stdout } = await settle(
      runCommand(InstallStatus, ["run-1", "--json", "--follow"]),
    );

    expect(exitCode).toBe(130);
    expect(stdout).toBe("");
    expect(stderr).toContain("run-1");
  });
});
