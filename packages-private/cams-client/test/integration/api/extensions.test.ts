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
const UNASSOCIATION = {
  appCleanup: "DONE",
  extension: { ...EXTENSION, currentStatus: "UNASSOCIATED" },
};

describe("getAllExtensions", () => {
  test("lists the extensions of the Commerce instance", async () => {
    const received = serveJson([EXTENSION]);

    await expect(client.getAllExtensions()).resolves.toEqual([EXTENSION]);
    expect(received).toMatchObject([
      { body: "", method: "GET", path: "/v1/extensions" },
    ]);
  });
});

describe("getExtensionById", () => {
  test("gets the extension by its id", async () => {
    const received = serveJson(EXTENSION);

    await expect(
      client.getExtensionById({ extensionId: "ext-1" }),
    ).resolves.toEqual(EXTENSION);
    expect(received).toMatchObject([
      { method: "GET", path: "/v1/extensions/ext-1" },
    ]);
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
    const received = serveJson(EXTENSION);

    await client.updateExtension(
      { description: "New", extensionId: "ext-1" },
      { headers: new Headers({ "x-extra": "preserved" }) },
    );

    expect(received[0]?.headers.get("x-extra")).toBe("preserved");
    expect(received[0]?.headers.has("if-match")).toBe(false);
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
      problem(409, {
        code: "uninstall-required",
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

describe("unassociateExtension", () => {
  const BASE = "/v1/extensions/ext-1";
  const json =
    (body: unknown, status = 200) =>
    () =>
      HttpResponse.json(body as object, { status });

  function serveFlow(answers: {
    preview: () => Response;
    start?: () => Response;
    sync?: () => Response;
    deletion?: () => Response;
  }) {
    const unanswered = () => new HttpResponse(null, { status: 500 });
    serveInOrder("post", `${BASE}/uninstallation/preview`, [answers.preview]);
    const start = serveInOrder("post", `${BASE}/uninstallation`, [
      answers.start ?? unanswered,
    ]);
    const sync = serveInOrder("post", `${BASE}/uninstallation/run-1/sync`, [
      answers.sync ?? unanswered,
    ]);
    const deletion = serveInOrder("delete", BASE, [
      answers.deletion ?? json(UNASSOCIATION),
    ]);

    return { deletion, start, sync };
  }

  test("uninstalls with the plan, follows the run until it succeeds and then unassociates", async () => {
    const succeeded = { ...RUN, status: "succeeded" };
    const calls = serveFlow({
      preview: json(PLAN_PREVIEW),
      start: json(RUN, 202),
      sync: json(succeeded),
    });

    await expect(
      client.unassociateExtension(
        { extensionId: "ext-1" },
        { pollInterval: 0 },
      ),
    ).resolves.toEqual({
      kind: "unassociated",
      run: succeeded,
      unassociation: UNASSOCIATION,
    });
    expect(
      [calls.start, calls.sync, calls.deletion].map((c) => c.count),
    ).toEqual([1, 1, 1]);
  });

  test("unassociates without a run when the uninstallation needs no plan", async () => {
    serveFlow({ preview: () => new HttpResponse(null, { status: 204 }) });

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({
      kind: "unassociated",
      run: null,
      unassociation: UNASSOCIATION,
    });
  });

  test("unassociates without a run when the app is not installed", async () => {
    serveFlow({
      preview: json(PLAN_PREVIEW),
      start: () =>
        problem(409, { code: "not-installed", detail: "Not installed" }),
    });

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({
      kind: "unassociated",
      run: null,
      unassociation: UNASSOCIATION,
    });
  });

  test("returns the answer of the deletion for an extension that is no longer associated", async () => {
    serveFlow({
      deletion: () => new HttpResponse(null, { status: 204 }),
      preview: () =>
        problem(409, { code: "not-associated", detail: "Unassociated" }),
    });

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "already-unassociated" });
  });

  test("returns the refusal of the preview without unassociating", async () => {
    const calls = serveFlow({
      preview: () =>
        problem(409, {
          code: "in-progress",
          detail: "The app is being installed.",
          retryable: true,
        }),
    });

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({
      kind: "in-progress",
      message: "The app is being installed.",
      run: null,
    });
    expect(calls.deletion.count).toBe(0);
  });

  test("returns the refusal of the start without following or unassociating", async () => {
    const calls = serveFlow({
      preview: json(PLAN_PREVIEW),
      start: json({ code: "stale-plan", message: "Plan again" }, 409),
    });

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "stale-plan", message: "Plan again" });
    expect([calls.sync.count, calls.deletion.count]).toEqual([0, 0]);
  });

  test("returns uninstall-failed with the failed run and keeps the association", async () => {
    const failed = {
      ...RUN,
      error: {
        key: "EVENTS_FAILED",
        message: "Events failed",
        path: ["events"],
      },
      status: "failed",
    };
    const calls = serveFlow({
      preview: json(PLAN_PREVIEW),
      start: json(RUN, 202),
      sync: json(failed),
    });

    await expect(
      client.unassociateExtension({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "uninstall-failed", run: failed });
    expect(calls.deletion.count).toBe(0);
  });
});
