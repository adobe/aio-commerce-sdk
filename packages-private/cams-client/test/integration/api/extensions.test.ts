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

import { describe, expect, test } from "vitest";

import {
  createInstanceClient,
  serveJson,
  serveNoContent,
} from "#test/fixtures/clients";
import { EXTENSION } from "#test/fixtures/responses";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();

describe("getAllExtensions", () => {
  test("lists the extensions of the Commerce instance in the headers", async () => {
    const received = serveJson([EXTENSION]);

    await expect(client.getAllExtensions()).resolves.toEqual([EXTENSION]);
    expect(received.request).toMatchObject({
      body: "",
      method: "GET",
      path: "/v1/extensions",
    });
    expect(received.request?.headers.get("authorization")).toBe(
      "Bearer user-token",
    );
    expect(received.request?.headers.get("x-org-id")).toBe("ims-org-id");
    expect(received.request?.headers.get("x-ac-url")).toBe(
      "https://commerce.example.com",
    );
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });

  test.each([
    ["no id", { ...EXTENSION, id: undefined }],
    ["an unknown status", { ...EXTENSION, currentStatus: "DONE" }],
    ["a disabled flag that is not a boolean", { ...EXTENSION, disabled: "no" }],
  ])("rejects an extension with %s", async (_, extension) => {
    serveJson([extension]);

    await expect(client.getAllExtensions()).rejects.toThrow(
      "unexpected answer",
    );
  });
});

describe("getExtensionById", () => {
  test("gets the extension by its encoded id", async () => {
    const received = serveJson(EXTENSION);

    await expect(
      client.getExtensionById({ extensionId: "e/1" }),
    ).resolves.toEqual(EXTENSION);
    expect(received.request).toMatchObject({
      method: "GET",
      path: "/v1/extensions/e%2F1",
    });
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });
});

describe("updateExtension", () => {
  test("patches the given fields with the version to update", async () => {
    const received = serveJson(EXTENSION);

    await expect(
      client.updateExtension({
        disabled: true,
        extensionId: "ext-1",
        ifMatch: '"3"',
        title: "New title",
      }),
    ).resolves.toEqual(EXTENSION);
    expect(received.request).toMatchObject({
      method: "PATCH",
      path: "/v1/extensions/ext-1",
    });
    expect(JSON.parse(received.request?.body ?? "")).toEqual({
      disabled: true,
      title: "New title",
    });
    expect(received.request?.headers.get("if-match")).toBe('"3"');
    expect(received.request?.headers.get("x-ac-url")).toBe(
      "https://commerce.example.com",
    );
  });

  test("keeps the headers of the request options and sends no If-Match without a version", async () => {
    const received = serveJson(EXTENSION);

    await client.updateExtension(
      { description: "New", extensionId: "ext-1" },
      { headers: new Headers({ "x-extra": "preserved" }) },
    );

    expect(received.request?.headers.get("x-extra")).toBe("preserved");
    expect(received.request?.headers.has("if-match")).toBe(false);
  });
});

describe("deleteExtension", () => {
  test("unassociates the extension and returns the cleanup result", async () => {
    const answer = {
      appCleanup: "DONE",
      extension: { ...EXTENSION, currentStatus: "UNASSOCIATED" },
    };
    const received = serveJson(answer);

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual(answer);
    expect(received.request).toMatchObject({
      body: "",
      method: "DELETE",
      path: "/v1/extensions/ext-1",
    });
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });

  test("returns null when the extension was already unassociated", async () => {
    serveNoContent();

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toBeNull();
  });

  test("rejects an unknown cleanup result", async () => {
    serveJson({ appCleanup: "SKIPPED", extension: EXTENSION });

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).rejects.toThrow("unexpected answer");
  });
});

describe("syncExtensionScopes", () => {
  test("posts to the scopes sync route and returns the tree", async () => {
    const answer = {
      outcome: "REFRESHED",
      scopes: [{ code: "base", children: [] }],
    };
    const received = serveJson(answer);

    await expect(
      client.syncExtensionScopes({ extensionId: "ext-1" }),
    ).resolves.toEqual(answer);
    expect(received.request).toMatchObject({
      body: "",
      method: "POST",
      path: "/v1/extensions/ext-1/scopes/sync",
    });
    expect(received.request?.headers.get("x-ac-url")).toBe(
      "https://commerce.example.com",
    );
  });

  test("rejects an unknown outcome", async () => {
    serveJson({ outcome: "DONE" });

    await expect(
      client.syncExtensionScopes({ extensionId: "ext-1" }),
    ).rejects.toThrow("unexpected answer");
  });
});
