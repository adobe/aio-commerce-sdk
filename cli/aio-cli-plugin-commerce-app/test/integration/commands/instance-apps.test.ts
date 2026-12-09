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

import { createCamsHandler } from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import Apps from "#commands/instance/apps";
import AppsConfigure from "#commands/instance/apps/configure";
import AppsOpen from "#commands/instance/apps/open";
import { extension, INSTANCE_URL, ORG_ID } from "#test/fixtures/cams";
import { runCommand, runJson } from "#test/fixtures/run-command";
import { camsRequests, camsServer, setupCamsTest } from "#test/setup/cams";

import type { ExtensionStatus } from "@aio-commerce-sdk/cams-client";

setupCamsTest();

/** An extension on `INSTANCE_URL` with the app's name, status and workspace. */
function app(
  id: string,
  name: string,
  status: ExtensionStatus,
  workspace = { id: "ws-1", name: "Stage" },
) {
  const base = extension(status);
  const { appConfig } = base.configuration;
  return {
    ...base,
    configuration: {
      ...base.configuration,
      appConfig: {
        ...appConfig,
        metadata: { ...appConfig.metadata, displayName: name },
      },
    },
    id,
    scope: {
      ...base.scope,
      workspaceId: workspace.id,
      workspaceName: workspace.name,
    },
  };
}

/** Answers the instance's extensions. */
function serveExtensions(extensions: unknown[]) {
  let request: Request | undefined;
  camsServer.use(
    createCamsHandler("get", "/v1/extensions", ({ request: received }) => {
      request = received;
      return HttpResponse.json(extensions);
    }),
  );

  return () => request;
}

describe("aio commerce instance apps", () => {
  test("lists every app of the instance, sorted by name", async () => {
    const received = serveExtensions([
      app("ext-2", "Tax sync", "UPGRADE_AVAILABLE", {
        id: "ws-2",
        name: "Prod",
      }),
      app("ext-1", "Purchase rules", "INSTALLED", {
        id: "ws-1",
        name: "Stage",
      }),
      app("ext-3", "Loyalty", "ASSOCIATED", { id: "ws-3", name: "QA" }),
    ]);

    const { exitCode, json } = await runJson(Apps, [INSTANCE_URL]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({
      apps: [
        {
          domains: ["business-config"],
          extensionId: "ext-3",
          name: "Loyalty",
          project: { id: "project-1" },
          status: "ASSOCIATED",
          version: extension("ASSOCIATED").currentVersion,
          workspace: { id: "ws-3", name: "QA" },
        },
        {
          domains: ["business-config"],
          extensionId: "ext-1",
          name: "Purchase rules",
          project: { id: "project-1" },
          status: "INSTALLED",
          version: extension("INSTALLED").currentVersion,
          workspace: { id: "ws-1", name: "Stage" },
        },
        {
          domains: ["business-config"],
          extensionId: "ext-2",
          name: "Tax sync",
          project: { id: "project-1" },
          status: "UPGRADE_AVAILABLE",
          version: extension("UPGRADE_AVAILABLE").currentVersion,
          workspace: { id: "ws-2", name: "Prod" },
        },
      ],
      instance: { baseUrl: INSTANCE_URL, type: "paas" },
    });
    expect(received()?.headers.get("x-ac-url")).toBe(INSTANCE_URL);
    expect(received()?.headers.get("x-org-id")).toBe(ORG_ID);
  });

  test("names the app's project and the domains its app config has content for", async () => {
    const base = app("ext-1", "Purchase rules", "INSTALLED");
    serveExtensions([
      {
        ...base,
        configuration: {
          ...base.configuration,
          appConfig: {
            adminUi: { menu: {} },
            businessConfig: {},
            eventing: { commerce: [] },
            webhooks: [],
          },
          project: {
            id: "project-1",
            name: "purchaserules",
            orgId: "1234",
            title: "Purchase Rules",
          },
        },
      },
    ]);

    const { json } = await runJson(Apps, [INSTANCE_URL]);

    expect(json.apps[0]).toMatchObject({
      domains: ["eventing", "admin-ui"],
      project: {
        id: "project-1",
        name: "purchaserules",
        title: "Purchase Rules",
      },
    });
  });

  test("names the app by its display name, not by its project's title", async () => {
    const base = app("ext-1", "Purchase Approval", "INSTALLED");
    const extensions = [
      {
        ...base,
        configuration: {
          ...base.configuration,
          project: { id: "project-1", title: "Test AIO" },
        },
        title: "Test AIO",
      },
    ];

    serveExtensions(extensions);
    const { stdout } = await runCommand(Apps, [INSTANCE_URL]);
    serveExtensions(extensions);
    const { json } = await runJson(Apps, [INSTANCE_URL]);

    expect(stdout.split("\t")[0]).toBe("Purchase Approval");
    expect(json.apps[0]).toMatchObject({
      name: "Purchase Approval",
      project: { title: "Test AIO" },
    });
  });

  test.each([
    { args: [], ids: [] },
    { args: ["--ids"], ids: ["ext-1", "ws-1"] },
  ])(
    "shows the extension and workspace ids with $args",
    async ({ args, ids }) => {
      serveExtensions([app("ext-1", "Purchase rules", "INSTALLED")]);

      const { stdout } = await runCommand(Apps, [INSTANCE_URL, ...args]);

      expect(
        stdout
          .trim()
          .split("\t")
          .filter((field) => ["ext-1", "ws-1"].includes(field)),
      ).toEqual(ids);
    },
  );

  test("--status keeps the apps with those statuses, also as the output writes them", async () => {
    serveExtensions([
      app("ext-1", "Purchase rules", "INSTALLED"),
      app("ext-2", "Tax sync", "UPGRADE_AVAILABLE"),
      app("ext-3", "Loyalty", "UNASSOCIATED"),
    ]);

    const { json } = await runJson(Apps, [
      INSTANCE_URL,
      "--status",
      "installed,UPGRADE_AVAILABLE",
    ]);

    expect(
      json.apps.map(({ extensionId }: { extensionId: string }) => extensionId),
    ).toEqual(["ext-1", "ext-2"]);
  });

  test("--status names a value it doesn't take as typed", async () => {
    const { exitCode, json } = await runJson(Apps, [
      INSTANCE_URL,
      "--status",
      "installed,BAD",
    ]);

    expect(exitCode).toBe(2);
    expect(json.error.details.invalid).toMatchObject([
      { input: "status", value: "BAD" },
    ]);
    expect(camsRequests).toEqual([]);
  });

  test("names the field of an answer that doesn't match its schema in diagnostics, without its value", async () => {
    const base = app("ext-1", "Purchase rules", "INSTALLED");
    serveExtensions([
      {
        ...base,
        configuration: {
          ...base.configuration,
          project: { orgId: ["leaked-value"] },
        },
      },
    ]);

    const { exitCode, stderr } = await runCommand(Apps, [
      INSTANCE_URL,
      "--verbose",
    ]);

    expect(exitCode).toBe(1);
    expect(stderr).toContain("0.configuration.project.orgId");
    expect(stderr).not.toContain("leaked-value");
  });

  test("exits with 0 and no app when none is associated", async () => {
    serveExtensions([]);

    const { exitCode, json } = await runJson(Apps, [INSTANCE_URL]);

    expect(exitCode).toBe(0);
    expect(json.apps).toEqual([]);
  });

  test("exits with 2 when no instance is given or saved", async () => {
    const { exitCode, json } = await runJson(Apps);

    expect(exitCode).toBe(2);
    expect(json.error.code).toBe("missing-input");
    expect(camsRequests).toEqual([]);
  });
});

describe("aio commerce instance apps open", () => {
  test.each([
    {
      instance: INSTANCE_URL,
      url: "https://experience.adobe.com/#/@org-1%40AdobeOrg/commerce/app-management/aHR0cHM6Ly9jb21tZXJjZS5leGFtcGxlLmNvbS9lbnYvcGFhcw==",
    },
    {
      instance: "https://eu1.api.commerce.adobe.com/BmfCVxeUxw2TkxQwvA5WpR",
      url: "https://experience.adobe.com/#/@org-1%40AdobeOrg/commerce/app-management/aHR0cHM6Ly9ldTEuYXBpLmNvbW1lcmNlLmFkb2JlLmNvbS9CbWZDVnhlVXh3MlRreFF3dkE1V3BSL2Vudi9zYWFz",
    },
  ])("prints the App Management UI of $instance", async ({ instance, url }) => {
    const { exitCode, stdout } = await runCommand(AppsOpen, [instance]);

    expect(exitCode).toBe(0);
    expect(stdout).toBe(`${url}\n`);
    expect(camsRequests).toEqual([]);
  });
});

describe("aio commerce instance apps configure", () => {
  test("prints the configuration page of the extension", async () => {
    const { exitCode, stdout } = await runCommand(AppsConfigure, [
      "ext-1",
      INSTANCE_URL,
    ]);

    expect(exitCode).toBe(0);
    expect(stdout).toBe(
      "https://experience.adobe.com/#/@org-1%40AdobeOrg/commerce/app-management/aHR0cHM6Ly9jb21tZXJjZS5leGFtcGxlLmNvbS9lbnYvcGFhcw==/configure/ext-1\n",
    );
  });
});
