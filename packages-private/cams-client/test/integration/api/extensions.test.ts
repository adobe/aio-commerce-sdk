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

import {
  createInstanceClient,
  problem,
  serve,
  serveInOrder,
  serveJson,
  serveNoContent,
} from "#test/fixtures/clients";
import { EXTENSION, PLAN_PREVIEW, RUN } from "#test/fixtures/responses";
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
    ).resolves.toEqual({ extension: EXTENSION, kind: "updated" });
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

  test("returns stale-config when the version to update is not the current one", async () => {
    serve(() =>
      problem(412, {
        code: "stale-config",
        detail: "If-Match does not match the current version.",
      }),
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
    const answer = {
      appCleanup: "DONE",
      extension: { ...EXTENSION, currentStatus: "UNASSOCIATED" },
    };
    const received = serveJson(answer);

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "unassociated", unassociation: answer });
    expect(received.request).toMatchObject({
      body: "",
      method: "DELETE",
      path: "/v1/extensions/ext-1",
    });
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });

  test("returns already-unassociated for a 204", async () => {
    serveNoContent();

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "already-unassociated" });
  });

  test.each([
    ["uninstall-required", "The app is still installed."],
    [
      "in-progress",
      "The app is being uninstalled; sync the attempt to finish it.",
    ],
  ])("returns %s", async (code, detail) => {
    serve(() =>
      problem(409, { code, detail, retryable: code === "in-progress" }),
    );

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).resolves.toMatchObject({ kind: code, message: detail });
  });

  test("throws when the app cannot clear its configuration", async () => {
    serve(() =>
      problem(502, {
        code: "app-cleanup-failed",
        detail:
          "The app could not clear its stored Commerce configuration, so it was not unassociated.",
        retryable: true,
      }),
    );

    await expect(
      client.deleteExtension({ extensionId: "ext-1" }),
    ).rejects.toMatchObject({ code: "app-cleanup-failed", retryable: true });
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

describe("unassociateExtension", () => {
  const BASE = "/v1/extensions/ext-1";
  const UNASSOCIATION = {
    appCleanup: "DONE",
    extension: { ...EXTENSION, currentStatus: "UNASSOCIATED" },
  };
  const SUCCEEDED = { ...RUN, operation: "uninstall", status: "succeeded" };
  const json =
    (body: unknown, status = 200) =>
    () =>
      HttpResponse.json(body as object, { status });

  test("uninstalls with the plan, follows the run until it succeeds and then unassociates", async () => {
    const start = serveInOrder("post", `${BASE}/uninstallation`, [
      json({ ...RUN, operation: "uninstall" }, 202),
    ]);
    serveInOrder("post", `${BASE}/uninstallation/preview`, [
      json({
        ...PLAN_PREVIEW,
        plan: { ...PLAN_PREVIEW.plan, operation: "uninstall" },
      }),
    ]);
    const sync = serveInOrder("post", `${BASE}/uninstallation/run-1/sync`, [
      json({ ...RUN, operation: "uninstall" }),
      json(SUCCEEDED),
    ]);
    const deletion = serveInOrder("delete", BASE, [json(UNASSOCIATION)]);

    await expect(
      client.unassociateExtension(
        { extensionId: "ext-1" },
        { pollInterval: 0 },
      ),
    ).resolves.toEqual({
      kind: "unassociated",
      run: SUCCEEDED,
      unassociation: UNASSOCIATION,
    });
    expect([start.count, sync.count, deletion.count]).toEqual([1, 2, 1]);
  });

  test("unassociates without a run when the uninstallation needs no plan", async () => {
    serveInOrder("post", `${BASE}/uninstallation/preview`, [
      () => new HttpResponse(null, { status: 204 }),
    ]);
    serveInOrder("delete", BASE, [json(UNASSOCIATION)]);

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({
      kind: "unassociated",
      run: null,
      unassociation: UNASSOCIATION,
    });
  });

  test("returns already-unassociated for an extension that is no longer associated", async () => {
    serveInOrder("post", `${BASE}/uninstallation/preview`, [
      () => problem(409, { code: "not-associated", detail: "Unassociated" }),
    ]);
    serveInOrder("delete", BASE, [
      () => new HttpResponse(null, { status: 204 }),
    ]);

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "already-unassociated" });
  });

  test("returns uninstall-required when CAMS still needs an uninstallation without a plan", async () => {
    serveInOrder("post", `${BASE}/uninstallation/preview`, [
      () => new HttpResponse(null, { status: 204 }),
    ]);
    serveInOrder("delete", BASE, [
      () =>
        problem(409, {
          code: "uninstall-required",
          detail: "The app is still installed.",
          retryable: false,
        }),
    ]);

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({
      kind: "uninstall-required",
      message: "The app is still installed.",
    });
  });

  test("returns uninstall-failed with the failed run and keeps the association", async () => {
    const FAILED = {
      ...RUN,
      error: {
        key: "EVENTS_FAILED",
        message: "Events failed",
        path: ["events"],
      },
      status: "failed",
    };
    serveInOrder("post", `${BASE}/uninstallation/preview`, [
      json(PLAN_PREVIEW),
    ]);
    serveInOrder("post", `${BASE}/uninstallation`, [json(RUN, 202)]);
    serveInOrder("post", `${BASE}/uninstallation/run-1/sync`, [json(FAILED)]);
    const deletion = serveInOrder("delete", BASE, [json(UNASSOCIATION)]);

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "uninstall-failed", run: FAILED });
    expect(deletion.count).toBe(0);
  });

  test("returns the refusal of the start without following or unassociating", async () => {
    serveInOrder("post", `${BASE}/uninstallation/preview`, [
      json(PLAN_PREVIEW),
    ]);
    serveInOrder("post", `${BASE}/uninstallation`, [
      json({ code: "stale-plan", message: "Plan again" }, 409),
    ]);
    const deletion = serveInOrder("delete", BASE, [json(UNASSOCIATION)]);

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "stale-plan", message: "Plan again" });
    expect(deletion.count).toBe(0);
  });
});
