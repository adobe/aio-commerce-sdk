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
  createCamsProblem,
  SAMPLE_EXTENSION,
} from "@aio-commerce-sdk/cams-client/testing";
import { describe, expect, test } from "vitest";

import { CamsClientError } from "#lib/errors";
import {
  createInstanceClient,
  serve,
  serveJson,
  serveNoContent,
} from "#test/fixtures/clients";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();
const UNASSOCIATION = {
  appCleanup: "DONE",
  extension: { ...SAMPLE_EXTENSION, currentStatus: "UNASSOCIATED" },
};

describe("getAllExtensions", () => {
  test("lists the extensions of the Commerce instance", async () => {
    const received = serveJson([SAMPLE_EXTENSION]);

    await expect(client.getAllExtensions()).resolves.toEqual([
      SAMPLE_EXTENSION,
    ]);
    expect(received).toMatchObject([
      { body: "", method: "GET", path: "/v1/extensions" },
    ]);
  });

  test("reads the Console ids of a project and its workspace as strings when CAMS sends numbers", async () => {
    serveJson([
      {
        ...SAMPLE_EXTENSION,
        configuration: {
          ...SAMPLE_EXTENSION.configuration,
          project: { id: 5678, name: "test-app", orgId: 1234 },
          workspace: { id: 91_011, name: "Upgrade" },
        },
      },
    ]);

    const [extension] = await client.getAllExtensions();

    expect(extension?.configuration.project).toEqual({
      id: "5678",
      name: "test-app",
      orgId: "1234",
    });
    expect(extension?.configuration.workspace).toEqual({
      id: "91011",
      name: "Upgrade",
    });
  });
});

describe("getExtensionById", () => {
  test("gets the extension by its id", async () => {
    const received = serveJson(SAMPLE_EXTENSION);

    await expect(
      client.getExtensionById({ extensionId: "ext-1" }),
    ).resolves.toEqual(SAMPLE_EXTENSION);
    expect(received).toMatchObject([
      { method: "GET", path: "/v1/extensions/ext-1" },
    ]);
  });

  test("throws for an extension without a field that CAMS always sends", async () => {
    const { configuration: _, ...withoutConfiguration } = SAMPLE_EXTENSION;
    serveJson(withoutConfiguration);

    await expect(
      client.getExtensionById({ extensionId: "ext-1" }),
    ).rejects.toThrow(CamsClientError);
  });
});

describe("updateExtension", () => {
  test("patches the given fields with the version to update", async () => {
    const received = serveJson(SAMPLE_EXTENSION);

    await expect(
      client.updateExtension({
        disabled: true,
        extensionId: "ext-1",
        ifMatch: '"3"',
        title: "New title",
      }),
    ).resolves.toEqual({ extension: SAMPLE_EXTENSION, kind: "updated" });
    expect(received).toMatchObject([
      {
        body: '{"disabled":true,"title":"New title"}',
        method: "PATCH",
        path: "/v1/extensions/ext-1",
      },
    ]);
    expect(received[0]?.headers.get("if-match")).toBe('"3"');
  });

  test("keeps the headers of the request options and sends no If-Match without a version", async () => {
    const received = serveJson(SAMPLE_EXTENSION);

    await client.updateExtension(
      { description: "New", extensionId: "ext-1" },
      { headers: new Headers({ "x-extra": "preserved" }) },
    );

    expect(received[0]?.headers.get("x-extra")).toBe("preserved");
    expect(received[0]?.headers.has("if-match")).toBe(false);
  });

  test("returns stale-config when the version to update is not the current one", async () => {
    serve(() =>
      createCamsProblem(
        "stale-config",
        { detail: "If-Match does not match the current version." },
        412,
      ),
    );

    await expect(
      client.updateExtension({ extensionId: "ext-1", ifMatch: '"2"' }),
    ).resolves.toEqual({
      kind: "stale-config",
      message: "If-Match does not match the current version.",
    });
  });
});

describe("deleteExtension", () => {
  test("unassociates the extension and returns the cleanup result", async () => {
    const received = serveJson(UNASSOCIATION);

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "unassociated", unassociation: UNASSOCIATION });
    expect(received).toMatchObject([
      { body: "", method: "DELETE", path: "/v1/extensions/ext-1" },
    ]);
  });

  test("returns already-unassociated for a 204", async () => {
    serveNoContent();

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "already-unassociated" });
  });

  test("returns uninstall-required while the app is installed", async () => {
    serve(() =>
      createCamsProblem("uninstall-required", {
        detail: "The app is still installed.",
        retryable: false,
      }),
    );

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({
      kind: "uninstall-required",
      message: "The app is still installed.",
    });
  });
});

describe("syncExtensionScopes", () => {
  test("posts to the scopes sync route and returns the tree", async () => {
    const answer = {
      outcome: "REFRESHED",
      scopes: [{ children: [], code: "base" }],
    };
    const received = serveJson(answer);

    await expect(
      client.syncExtensionScopes({ extensionId: "ext-1" }),
    ).resolves.toEqual(answer);
    expect(received).toMatchObject([
      { body: "", method: "POST", path: "/v1/extensions/ext-1/scopes/sync" },
    ]);
  });
});
