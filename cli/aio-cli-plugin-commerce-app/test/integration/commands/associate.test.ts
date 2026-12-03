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
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import Associate from "#commands/associate";
import { extension, INSTANCE_URL, ORG_ID } from "#test/fixtures/cams";
import { runJson } from "#test/fixtures/run-command";
import {
  camsRequests,
  camsServer,
  setupCamsTest,
  stubAioConfigEnv,
} from "#test/setup/cams";

setupCamsTest();

const ASSOCIATION = extension("ASSOCIATED");
const DEFAULT_INSTANCE = {
  AIO_COMMERCE_INSTANCE_ENV: "paas",
  AIO_COMMERCE_INSTANCE_URL: INSTANCE_URL,
};

describe("aio commerce app associate", () => {
  test.each([
    {
      argv: [],
      env: "paas",
      name: "the global default",
      url: INSTANCE_URL,
    },
    {
      argv: [
        "--instance",
        "https://saas.example.com/tenant-1/",
        "--instance-env",
        "saas",
      ],
      env: "saas",
      name: "--instance over the global default",
      url: "https://saas.example.com/tenant-1",
    },
  ])("associates the workspace with $name", async ({ argv, env, url }) => {
    stubAioConfigEnv(DEFAULT_INSTANCE);
    let request: Request | undefined;
    camsServer.use(
      createCamsHandler(
        "post",
        "/v1/extensions/association",
        ({ request: received }) => {
          request = received.clone();
          return HttpResponse.json(ASSOCIATION, { status: 201 });
        },
      ),
    );

    const { exitCode, json } = await runJson(Associate, argv);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ association: ASSOCIATION, kind: "associated" });
    expect(request?.headers.get("x-ac-url")).toBe(url);
    expect(request?.headers.get("x-ac-env")).toBe(env);
    await expect(request?.json()).resolves.toEqual({
      projectId: "project-1",
      workspaceId: "ws-1",
    });
  });

  test.each([
    {
      answer: () =>
        createCamsProblem("duplicate-association", {
          divergent: false,
          existingId: "ext-1",
        }),
      exitCode: 0,
      json: { associationId: "ext-1", kind: "already-associated" },
      name: "with this instance",
    },
    {
      answer: () =>
        createCamsProblem("workspace-already-associated", {
          commerceId: "commerce-2",
          existingId: "ext-2",
        }),
      exitCode: 1,
      json: {
        error: {
          code: "workspace-already-associated",
          hint: expect.stringContaining("aio commerce app unassociate"),
          message: expect.any(String),
        },
      },
      name: "with another instance",
    },
  ])(
    "exits with $exitCode when the workspace is already associated $name",
    async ({ answer, exitCode, json }) => {
      stubAioConfigEnv(DEFAULT_INSTANCE);
      camsServer.use(
        createCamsHandler("post", "/v1/extensions/association", answer),
      );

      const result = await runJson(Associate);

      expect(result.exitCode).toBe(exitCode);
      expect(result.json).toEqual(json);
    },
  );

  test("exits with 2 when there is no instance to associate with", async () => {
    const { exitCode, json } = await runJson(Associate);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("missing-input");
    expect(camsRequests).toEqual([]);
  });

  test("--dry-run checks the association with the service and creates nothing", async () => {
    stubAioConfigEnv(DEFAULT_INSTANCE);
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/association/preview", () =>
        HttpResponse.json({
          app: {
            appId: "app-1",
            displayName: "My App",
            projectId: "project-1",
            projectName: "my-app",
            version: "1.0.0",
            workspaceId: "ws-1",
            workspaceName: "Stage",
          },
          appConfig: { metadata: { displayName: "My App", version: "1.0.0" } },
          canAssociate: true,
        }),
      ),
    );

    const { exitCode, json } = await runJson(Associate, ["--dry-run"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      changes: [{ action: "create", resource: "association" }],
      dryRun: true,
      target: { instance: { env: "paas", url: INSTANCE_URL }, org: ORG_ID },
    });
    expect(camsRequests).toEqual(["POST /v1/extensions/association/preview"]);
  });

  test("--dry-run exits with 1 when the service says the app can't be associated", async () => {
    stubAioConfigEnv(DEFAULT_INSTANCE);
    camsServer.use(
      createCamsHandler("post", "/v1/extensions/association/preview", () =>
        HttpResponse.json({
          canAssociate: false,
          message: "The app config is invalid.",
          reasonCode: "invalid-app-config",
        }),
      ),
    );

    const { exitCode, json } = await runJson(Associate, ["--dry-run"]);

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject({
      code: "invalid-app-config",
      message: "The app config is invalid.",
    });
  });
});
