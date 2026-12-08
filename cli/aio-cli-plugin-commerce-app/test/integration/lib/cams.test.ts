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

import { writeAioConfig } from "@adobe/aio-cli-lib-commerce/project";
import {
  createCamsHandler,
  createCamsProblem,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import InstallStatus from "#commands/install/status";
import {
  ASSOCIATED_TARGET,
  INSTANCE_URL,
  ORG_ID,
  run,
  TOKEN,
} from "#test/fixtures/cams";
import { writeProjectFiles } from "#test/fixtures/project";
import { runCommand, runJson, settle } from "#test/fixtures/run-command";
import {
  bindProject,
  camsRequests,
  camsServer,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
  writeGlobalConfig,
} from "#test/setup/cams";

const cams = setupCamsTest();

const RUN = "/v1/extensions/ext-1/installation/run-1";
const SYNC = "/v1/extensions/ext-1/installation/run-1/sync";
const OTHER_URL = "https://other.example.com";

describe("the commands that call CAMS", () => {
  test("send the login token, the workspace's org and the associated instance", async () => {
    serveAssociation();
    let request: Request | undefined;
    camsServer.use(
      createCamsHandler("post", SYNC, ({ request: received }) => {
        request = received;
        return HttpResponse.json(run("run-1", "in-progress"));
      }),
    );

    const { exitCode, json } = await runJson(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      run: run("run-1", "in-progress"),
      target: ASSOCIATED_TARGET,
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
      createCamsHandler("post", SYNC, ({ request }) => {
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
      next: [],
      retryable: false,
    });
  });

  test("accept --instance for the associated instance", async () => {
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, [
      "run-1",
      "--instance",
      `${INSTANCE_URL}/`,
    ]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      run: run("run-1", "succeeded"),
      target: { ...ASSOCIATED_TARGET, source: "selector" },
    });
  });

  test("warn once and name sync when .aio selects another instance than the association", async () => {
    await bindProject(cams.projectDir, OTHER_URL);
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, stderr } = await runCommand(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(stderr.split(OTHER_URL)).toHaveLength(2);
    expect(stderr).toContain(INSTANCE_URL);
    expect(stderr).toContain("aio commerce app sync");
  });

  test("warn once and name sync when .aio records no instance and the saved default is another one", async () => {
    await writeGlobalConfig({
      commerce: {
        instance: { baseUrl: OTHER_URL, orgId: ORG_ID, type: "paas" },
      },
      console: { org: { code: ORG_ID } },
    });
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, stderr } = await runCommand(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(stderr.split(OTHER_URL)).toHaveLength(2);
    expect(stderr).toContain("aio commerce app sync");
  });

  test("warn and name sync when .aio selects an instance and the workspace has no association", async () => {
    await bindProject(cams.projectDir);
    serveNoAssociation();

    const { exitCode, stderr } = await runCommand(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(1);
    expect(stderr).toContain(INSTANCE_URL);
    expect(stderr).toContain("aio commerce app sync");
  });

  test("warn once when the saved default is another instance than the associated one", async () => {
    await bindProject(cams.projectDir);
    await writeGlobalConfig({
      commerce: {
        instance: { baseUrl: OTHER_URL, orgId: ORG_ID, type: "paas" },
      },
      console: { org: { code: ORG_ID } },
    });
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, stderr } = await runCommand(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(stderr.split(OTHER_URL)).toHaveLength(2);
    expect(stderr).not.toContain("aio commerce app sync");
  });

  test("warn with the next step and act on the association when the saved instance is invalid", async () => {
    await writeAioConfig(cams.projectDir, "commerce.instance", "invalid");
    serveAssociation();
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, stderr } = await runCommand(InstallStatus, ["run-1"]);

    expect(exitCode).toBe(0);
    expect(stderr).toContain("aio config delete commerce.instance --local");
  });

  test.each([
    {
      code: "instance-mismatch",
      exitCode: 1,
      instance: "https://other.example.com",
    },
    { code: "invalid-instance", exitCode: 2, instance: "commerce.example.com" },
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
        createCamsProblem(
          "commerce-access-denied",
          { detail: "No access." },
          403,
        ),
      error: {
        code: "commerce-access-denied",
        details: {
          service: {
            code: "commerce-access-denied",
            message: "No access.",
            name: "Commerce App Management Service",
          },
        },
        hint: expect.any(String),
        message: "No access.",
        next: [],
        retryable: false,
      },
      exitCode: 1,
    },
    {
      answer: () =>
        createCamsProblem("attempt-not-found", { detail: "No run." }, 404),
      error: {
        code: "attempt-not-found",
        details: {
          service: {
            code: "attempt-not-found",
            message: "No run.",
            name: "Commerce App Management Service",
          },
        },
        message: "No run.",
        next: [],
        retryable: false,
      },
      exitCode: 3,
    },
  ])(
    "pass the code of a CAMS failure through and exit with $exitCode",
    async ({ answer, error, exitCode }) => {
      serveAssociation();
      camsServer.use(createCamsHandler("post", SYNC, answer));

      const result = await runJson(InstallStatus, ["run-1"]);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json).toEqual({ error });
    },
  );
});

describe("--follow", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      fakeNodeBuiltins: true,
      toFake: ["setTimeout", "clearTimeout"],
    });
    serveAssociation();
    camsServer.use(
      createCamsHandler("get", RUN, () =>
        HttpResponse.json(run("run-1", "pending")),
      ),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("syncs the run until it succeeds", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "succeeded")),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      run: run("run-1", "succeeded"),
      target: ASSOCIATED_TARGET,
      timedOut: false,
    });
    expect(camsRequests).toContain(`POST ${SYNC}`);
  });

  test("prints the app's version when the run succeeds", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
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

  test("exits with 1 and run-failed with the failed step when the run fails", async () => {
    const failed = run("run-1", "failed", {
      activations: { execution: "activation-2", start: "activation-1" },
      error: {
        key: "events-failed",
        message: "A provider is missing.",
        path: ["installation", "events"],
      },
      step: {
        children: [
          {
            children: [],
            id: "events",
            meta: { description: null, label: "Events" },
            name: "events",
            path: ["installation", "events"],
            status: "failed",
          },
        ],
        id: "root",
        meta: { label: "Installation" },
        name: "installation",
        path: ["installation"],
        status: "failed",
      },
    });
    camsServer.use(
      createCamsHandler("post", SYNC, () => HttpResponse.json(failed)),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(1);
    expect(json.error).toEqual({
      code: "run-failed",
      details: {
        activations: { execution: "activation-2", start: "activation-1" },
        error: { key: "events-failed", message: "A provider is missing." },
        operation: "install",
        runId: "run-1",
        step: ["installation", "events"],
      },
      hint: expect.any(String),
      message: expect.any(String),
      next: [
        {
          argv: ["aio", "rt", "activation", "logs", "activation-2"],
          command: "aio rt activation logs activation-2",
        },
      ],
      retryable: false,
    });
  });

  test("retries a failed sync, naming its status but not its URL, and follows the run to its end", async () => {
    let syncs = 0;
    camsServer.use(
      createCamsHandler("post", SYNC, () => {
        syncs += 1;
        return syncs === 1
          ? createCamsProblem("upstream-app", {}, 503)
          : HttpResponse.json(run("run-1", "succeeded"));
      }),
    );

    const { exitCode, stderr } = await settle(
      runCommand(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(0);
    expect(syncs).toBe(2);
    expect(stderr).toContain("503");
    expect(stderr).not.toContain(SYNC);
  });

  test("logs each request to CAMS and each retry with --verbose", async () => {
    let syncs = 0;
    camsServer.use(
      createCamsHandler("post", SYNC, () => {
        syncs += 1;
        return syncs === 1
          ? createCamsProblem("upstream-app", {}, 503)
          : HttpResponse.json(run("run-1", "succeeded"));
      }),
    );

    const { exitCode, stderr } = await settle(
      runCommand(InstallStatus, ["run-1", "--follow", "--verbose"]),
    );

    const syncLog = stderr
      .split("\n")
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line))
      .filter(({ url }) => url !== undefined && new URL(url).pathname === SYNC)
      .map(({ attempt, method, status }) => ({ attempt, method, status }));

    expect(exitCode).toBe(0);
    expect(syncLog).toEqual([
      { method: "POST", status: 503 },
      { attempt: 1, method: "POST" },
      { method: "POST", status: 200 },
    ]);
  });

  test("stops following at once when CAMS marks a failure as not retryable", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        createCamsProblem("upstream-app", { retryable: false }, 503),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject({
      code: "upstream-app",
      retryable: false,
    });
    expect(
      camsRequests.filter((request) => request === `POST ${SYNC}`),
    ).toHaveLength(1);
  });

  test("passes the code of a CAMS failure while following through", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        createCamsProblem(
          "commerce-access-denied",
          { detail: "No access." },
          403,
        ),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject({
      code: "commerce-access-denied",
      message: "No access.",
    });
  });

  test("stops following after the failures in a row that can pass", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        createCamsProblem("upstream-app", {}, 503),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow"]),
    );

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject({ code: "upstream-app", retryable: true });
    expect(
      camsRequests.filter((request) => request === `POST ${SYNC}`),
    ).toHaveLength(9);
  });

  test("exits with 4 and the latest state when the timeout passes", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () =>
        HttpResponse.json(run("run-1", "in-progress")),
      ),
    );

    const { exitCode, json } = await settle(
      runJson(InstallStatus, ["run-1", "--follow", "--timeout", "1s"]),
    );

    expect(exitCode).toBe(4);
    expect(json).toEqual({
      run: run("run-1", "in-progress"),
      target: ASSOCIATED_TARGET,
      timedOut: true,
    });
  });

  test("exits with 130 and prints the run id on stderr on Ctrl-C", async () => {
    camsServer.use(
      createCamsHandler("post", SYNC, () => {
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
