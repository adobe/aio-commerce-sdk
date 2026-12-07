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
  writeGlobalConfig,
} from "#test/setup/cams";

setupCamsTest();

const ASSOCIATION = extension("ASSOCIATED");
const PAAS_DEFAULT = { baseUrl: INSTANCE_URL, orgId: ORG_ID, type: "paas" };
const SAAS_URL = "https://na1-sandbox.api.commerce.adobe.com/tenant-1";
const SAAS_DEFAULT = {
  baseUrl: SAAS_URL,
  environment: "sandbox",
  orgId: ORG_ID,
  region: "na1",
  tenantId: "tenant-1",
  type: "saas",
};

/** Saves the global default instance for `ORG_ID`, the org selected in aio. */
function saveDefaultInstance(instance: Record<string, string>) {
  return writeGlobalConfig({
    commerce: { instance },
    console: { org: { code: ORG_ID } },
  });
}

describe("aio commerce app associate", () => {
  test.each([
    {
      argv: [],
      env: "paas",
      name: "a PaaS global default",
      saved: PAAS_DEFAULT,
      url: INSTANCE_URL,
    },
    {
      argv: [],
      env: "saas",
      name: "a SaaS global default",
      saved: SAAS_DEFAULT,
      url: SAAS_URL,
    },
    {
      argv: ["--instance", "https://na1.api.commerce.adobe.com/tenant-2/"],
      env: "saas",
      name: "a SaaS --instance over the global default",
      saved: PAAS_DEFAULT,
      url: "https://na1.api.commerce.adobe.com/tenant-2",
    },
    {
      argv: ["--instance", "https://commerce.example.org/"],
      env: "paas",
      name: "a PaaS --instance over the global default",
      saved: SAAS_DEFAULT,
      url: "https://commerce.example.org",
    },
  ])(
    "associates the workspace with $name",
    async ({ argv, env, saved, url }) => {
      await saveDefaultInstance(saved);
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
    },
  );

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
          next: [],
          retryable: false,
        },
      },
      name: "with another instance",
    },
  ])(
    "exits with $exitCode when the workspace is already associated $name",
    async ({ answer, exitCode, json }) => {
      await saveDefaultInstance(PAAS_DEFAULT);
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

  test.each([
    {
      code: "invalid-context",
      config: {
        commerce: { instance: { baseUrl: INSTANCE_URL, orgId: ORG_ID } },
        console: { org: { code: ORG_ID } },
      },
      exitCode: 1,
      name: "the global default has no deployment type",
    },
    {
      code: "org-mismatch",
      config: {
        commerce: { instance: PAAS_DEFAULT },
        console: { org: { code: "org-2@AdobeOrg" } },
      },
      exitCode: 1,
      name: "aio has selected another org than the global default's",
    },
    {
      code: "org-required",
      config: { commerce: { instance: PAAS_DEFAULT } },
      exitCode: 2,
      name: "aio has selected no org",
    },
  ])("exits with $exitCode when $name", async ({ code, config, exitCode }) => {
    await writeGlobalConfig(config);

    const result = await runJson(Associate);

    expect(result.exitCode).toBe(exitCode);
    expect(result.json.error.code).toBe(code);
    expect(camsRequests).toEqual([]);
  });

  test.each([
    { code: "invalid-saas-host", url: "https://api.commerce.adobe.com/t-1" },
    {
      code: "invalid-saas-host",
      url: "https://na1-dev.api.commerce.adobe.com/t-1",
    },
    { code: "invalid-saas-tenant", url: "https://na1.api.commerce.adobe.com" },
    {
      code: "invalid-saas-tenant",
      url: "https://na1.api.commerce.adobe.com/t-1/graphql",
    },
  ])("exits with 2 and $code for --instance $url", async ({ code, url }) => {
    const { exitCode, json } = await runJson(Associate, ["--instance", url]);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe(code);
    expect(camsRequests).toEqual([]);
  });

  test("--dry-run checks the association with the service and creates nothing", async () => {
    await saveDefaultInstance(SAAS_DEFAULT);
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
      changes: [
        {
          action: "create",
          resource: "association",
          summary: expect.any(String),
        },
      ],
      dryRun: true,
      target: {
        instance: {
          baseUrl: SAAS_URL,
          id: "tenant-1",
          name: null,
          type: "saas",
        },
        org: ORG_ID,
      },
    });
    expect(camsRequests).toEqual(["POST /v1/extensions/association/preview"]);
  });

  test("--dry-run exits with 1 when the service says the app can't be associated", async () => {
    await saveDefaultInstance(PAAS_DEFAULT);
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
