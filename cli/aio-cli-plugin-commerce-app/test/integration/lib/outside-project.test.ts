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

import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createCamsHandler,
  createCamsProblem,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Associate from "#commands/app/associate/index";
import Install from "#commands/app/install/index";
import InstallStatus from "#commands/app/install/status/index";
import Unassociate from "#commands/app/unassociate/index";
import { extension, INSTANCE_URL, ORG_ID, run } from "#test/fixtures/cams";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  serveAssociation,
  setupCamsTest,
} from "#test/setup/cams";

const cams = setupCamsTest();

/** The extension `ext-3` of a workspace, on `INSTANCE_URL`. */
function workspaceExtension(workspaceId: string, workspaceName: string) {
  const base = extension("INSTALLED");
  return {
    ...base,
    id: "ext-3",
    scope: { ...base.scope, workspaceId, workspaceName },
  };
}

/** Answers the workspaces `ws-2` and `ws-3` with their extension `ext-3`. */
function serveWorkspaces() {
  camsServer.use(
    createCamsHandler("get", "/v1/workspaces/ws-2/extensions", () =>
      HttpResponse.json([workspaceExtension("ws-2", "Production")]),
    ),
    createCamsHandler("get", "/v1/workspaces/ws-3/extensions", () =>
      HttpResponse.json([workspaceExtension("ws-3", "QA")]),
    ),
    createCamsHandler("get", "/v1/extensions/ext-3", () =>
      HttpResponse.json(workspaceExtension("ws-3", "QA")),
    ),
  );
}

describe("the lifecycle commands outside an app project", () => {
  let folder = "";

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "outside-project-"));
    process.chdir(folder);
    // Only an app project's .aio or CI selects a workspace in `project`.
    vi.unstubAllEnvs();
  });

  afterEach(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  test.each([
    {
      argv: [],
      name: "the workspace the console selects",
      request: "GET /v1/workspaces/ws-2/extensions",
      workspace: { id: "ws-2", name: "Production" },
    },
    {
      argv: ["--workspace", "ws-3"],
      name: "the workspace --workspace names",
      request: "GET /v1/workspaces/ws-3/extensions",
      workspace: { id: "ws-3", name: "QA" },
    },
    {
      argv: ["--extension", "ext-3", "--instance", INSTANCE_URL],
      name: "the extension --extension names",
      request: "GET /v1/extensions/ext-3",
      workspace: { id: "ws-3", name: "QA" },
    },
  ])("act on $name", async ({ argv, request, workspace }) => {
    serveWorkspaces();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-3/installation/run-1/sync",
        () => HttpResponse.json(run("run-1", "in-progress")),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, ["run-1", ...argv]);

    expect(exitCode).toBe(0);
    expect(json.target.workspace).toEqual(workspace);
    expect(camsRequests[0]).toBe(request);
  });

  test("warn when the saved default is another instance than the associated one", async () => {
    const other = "https://other.example.com";
    await cams.aioConfig.write({
      commerce: { instance: { baseUrl: other, orgId: ORG_ID, type: "paas" } },
    });
    serveWorkspaces();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-3/installation/run-1/sync",
        () => HttpResponse.json(run("run-1", "in-progress")),
      ),
    );

    const { exitCode, stderr } = await runCommand(InstallStatus, [
      "run-1",
      "--workspace",
      "ws-3",
    ]);

    expect(exitCode).toBe(0);
    expect(stderr).toContain(other);
  });

  test("exit with 2 for --extension without an instance to look in", async () => {
    const { exitCode, json } = await runJson(InstallStatus, [
      "--extension",
      "ext-3",
    ]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("missing-input");
    expect(camsRequests).toEqual([]);
  });

  test("exit with 3 when the instance has no extension --extension names", async () => {
    camsServer.use(
      createCamsHandler("get", "/v1/extensions/ext-9", () =>
        createCamsProblem("not-found", {}, 404),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, [
      "--extension",
      "ext-9",
      "--instance",
      INSTANCE_URL,
    ]);

    expect(exitCode).toBe(3);
    expect(json.error.code).toBe("extension-not-found");
    expect(json.error.next.map(({ argv }: { argv: string[] }) => argv)).toEqual(
      [["aio", "commerce", "instance", "apps", INSTANCE_URL]],
    );
  });

  test("ask whether the --workspace id is right when the workspace has no association", async () => {
    camsServer.use(
      createCamsHandler("get", "/v1/workspaces/ws-9/extensions", () =>
        HttpResponse.json([]),
      ),
    );

    const { exitCode, json } = await runJson(InstallStatus, [
      "--workspace",
      "ws-9",
    ]);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("not-associated");
    expect(json.error.possibleCauses).toHaveLength(1);
  });

  test("exit with 2 before a start on the console selection when there is no terminal", async () => {
    serveWorkspaces();

    const { exitCode, json } = await runJson(Install, ["--yes"]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("missing-input");
    expect(json.error.details.missing).toEqual(["workspace"]);
    expect(camsRequests).toEqual(["GET /v1/workspaces/ws-2/extensions"]);
  });

  test("name the workspace in the commands they print", async () => {
    serveWorkspaces();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-3/installation/preview",
        () =>
          createCamsProblem("in-progress", {
            attempt: run("run-7", "pending", { operation: "upgrade" }),
          }),
      ),
    );

    const { exitCode, json } = await runJson(Install, [
      "--workspace",
      "ws-2",
      "--yes",
    ]);

    expect(exitCode).toBe(1);
    expect(json.error.next.map(({ argv }: { argv: string[] }) => argv)).toEqual(
      [
        [
          "aio",
          "commerce",
          "app",
          "upgrade",
          "status",
          "run-7",
          "--workspace",
          "ws-2",
          "--follow",
        ],
      ],
    );
  });

  test("unassociate removes the association and writes no .aio", async () => {
    serveWorkspaces();
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/ext-3/uninstallation/preview",
        () => new HttpResponse(null, { status: 204 }),
      ),
      createCamsHandler("post", "/v1/extensions/ext-3/uninstallation", () =>
        HttpResponse.json({ extension: extension("UNINSTALLED") }),
      ),
      createCamsHandler("delete", "/v1/extensions/ext-3", () =>
        HttpResponse.json({
          appCleanup: "DONE",
          extension: extension("UNASSOCIATED"),
        }),
      ),
    );

    const { exitCode, json } = await runJson(Unassociate, [
      "--workspace",
      "ws-2",
      "--yes",
    ]);

    expect(exitCode).toBe(0);
    expect(json.outcome).toBe("unassociated");
    expect(camsRequests).toContain("DELETE /v1/extensions/ext-3");
    expect(existsSync(join(folder, ".aio"))).toBe(false);
  });

  test("associate associates the workspace --project and --workspace name and writes no .aio", async () => {
    let body: unknown;
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/association",
        async ({ request }) => {
          body = await request.json();
          return HttpResponse.json(workspaceExtension("ws-2", "Production"), {
            status: 201,
          });
        },
      ),
    );

    const { exitCode } = await runJson(Associate, [
      "--project",
      "project-2",
      "--workspace",
      "ws-2",
      "--instance",
      INSTANCE_URL,
    ]);

    expect(exitCode).toBe(0);
    expect(body).toEqual({ projectId: "project-2", workspaceId: "ws-2" });
    expect(existsSync(join(folder, ".aio"))).toBe(false);
  });

  test("associate exits with 2 without --project and --workspace when there is no terminal", async () => {
    const { exitCode, json } = await runJson(Associate, [
      "--instance",
      INSTANCE_URL,
    ]);

    expect(exitCode).toBe(2);
    expect(json.error.details.missing).toEqual(["project", "workspace"]);
    expect(camsRequests).toEqual([]);
  });
});

describe("the lifecycle commands in an app project", () => {
  test("associate exits with 2 when --workspace names another workspace", async () => {
    const { exitCode, json } = await runJson(Associate, [
      "--project",
      "project-1",
      "--workspace",
      "ws-9",
    ]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("workspace-mismatch");
  });

  test.each([
    {
      argv: ["--workspace", "ws-9"],
      code: "workspace-mismatch",
      name: "--workspace names another workspace",
    },
    {
      argv: ["--extension", "ext-9"],
      code: "extension-mismatch",
      name: "--extension names another extension",
    },
  ])("exit with 2 when $name", async ({ argv, code }) => {
    serveAssociation();

    const { exitCode, json } = await runJson(InstallStatus, ["run-1", ...argv]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe(code);
  });
});
