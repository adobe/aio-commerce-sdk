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

import { CamsClientError, CamsConflictError } from "#lib/errors";
import {
  appError,
  createInstanceClient,
  problem,
  serve,
  serveInOrder,
  serveJson,
  serveNoContent,
} from "#test/fixtures/clients";
import {
  BLOCKING_ISSUE,
  PLAN_PREVIEW,
  RUN,
  VALIDATION,
} from "#test/fixtures/responses";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();
const RUN_IDS = { extensionId: "e/1", runId: "r/1" };
const SUCCEEDED = {
  ...RUN,
  completedAt: "2026-01-01T00:01:00Z",
  result: { appVersion: "2.0.0", snapshotId: "snapshot-1" },
  status: "succeeded",
};

/** Collects every run that following yields. */
async function collect(runs: AsyncIterable<unknown>) {
  const seen: unknown[] = [];
  for await (const run of runs) {
    seen.push(run);
  }

  return seen;
}

describe.each([
  {
    follow: client.followInstallationRun,
    getRun: client.getInstallationRun,
    path: "/v1/extensions/e%2F1/installation",
    preview: client.previewInstallation,
    start: client.startInstallation,
    syncName: "syncInstallationRun",
    syncRun: client.syncInstallationRun,
  },
  {
    follow: client.followUninstallationRun,
    getRun: client.getUninstallationRun,
    path: "/v1/extensions/e%2F1/uninstallation",
    preview: client.previewUninstallation,
    start: client.startUninstallation,
    syncName: "syncUninstallationRun",
    syncRun: client.syncUninstallationRun,
  },
  {
    follow: client.followUpgradeRun,
    getRun: client.getUpgradeRun,
    path: "/v1/extensions/e%2F1/upgrades",
    preview: client.previewUpgrade,
    start: client.startUpgrade,
    syncName: "syncUpgradeRun",
    syncRun: client.syncUpgradeRun,
  },
] as const)(
  "the lifecycle routes under $path",
  ({ follow, getRun, path, preview, start, syncName, syncRun }) => {
    test("preview posts without a body and returns the plan with its validation", async () => {
      const received = serveJson(PLAN_PREVIEW);

      await expect(preview({ extensionId: "e/1" })).resolves.toEqual({
        kind: "planned",
        preview: PLAN_PREVIEW,
      });
      expect(received.request).toMatchObject({
        body: "",
        method: "POST",
        path: `${path}/preview`,
      });
      expect(received.request?.headers.get("x-ac-url")).toBe(
        "https://commerce.example.com",
      );
      expect(received.request?.headers.get("x-ac-env")).toBe("paas");
    });

    test("preview returns the blocking issues of a plan the app refused", async () => {
      serve(() =>
        appError(409, {
          code: "plan-blocked",
          issues: [BLOCKING_ISSUE],
          message: "The app answered 409",
        }),
      );

      await expect(preview({ extensionId: "e/1" })).resolves.toEqual({
        issues: [BLOCKING_ISSUE],
        kind: "plan-blocked",
        message: "The app answered 409",
      });
    });

    test("preview rejects a blocked plan without its issues", async () => {
      serve(() => appError(409, { code: "plan-blocked", message: "Blocked" }));

      await expect(preview({ extensionId: "e/1" })).rejects.toThrow(
        "unexpected answer",
      );
    });

    test.each([
      ["the run the app names", { attempt: RUN }, RUN],
      ["no run when the app names none", {}, null],
      [
        "no run when the run it names is unreadable",
        { attempt: { id: 1 } },
        null,
      ],
    ])("preview returns in-progress with %s", async (_, extra, run) => {
      serve(() =>
        appError(409, { code: "in-progress", message: "Busy", ...extra }),
      );

      await expect(preview({ extensionId: "e/1" })).resolves.toEqual({
        kind: "in-progress",
        message: "Busy",
        run,
      });
    });

    test("preview returns in-progress when CAMS refuses because a run is open", async () => {
      serve(() =>
        problem(409, {
          code: "in-progress",
          detail: "The app is being installed.",
          retryable: true,
        }),
      );

      await expect(preview({ extensionId: "e/1" })).resolves.toEqual({
        kind: "in-progress",
        message: "The app is being installed.",
        run: null,
      });
    });

    test("preview throws a conflict error for a 409 that is not an outcome", async () => {
      serve(() =>
        appError(409, { code: "unreadable-state", message: "Unreadable" }),
      );

      await expect(preview({ extensionId: "e/1" })).rejects.toMatchObject({
        code: "unreadable-state",
        constructor: CamsConflictError,
        message: "Unreadable",
        origin: "app",
      });
    });

    test("start posts the plan id and returns the run of the 202", async () => {
      const received = serveJson(RUN, 202);

      await expect(
        start({ extensionId: "e/1", planId: "plan-1" }),
      ).resolves.toEqual({ kind: "started", run: RUN });
      expect(received.request).toMatchObject({ method: "POST", path });
      expect(JSON.parse(received.request?.body ?? "")).toEqual({
        planId: "plan-1",
      });
      expect(received.request?.headers.get("x-ac-env")).toBe("paas");
    });

    test("start returns stale-plan when the plan is not the pending one", async () => {
      serve(() => appError(409, { code: "stale-plan", message: "Plan again" }));

      await expect(
        start({ extensionId: "e/1", planId: "plan-1" }),
      ).resolves.toEqual({ kind: "stale-plan", message: "Plan again" });
    });

    test("start returns in-progress with the open run", async () => {
      serve(() =>
        appError(409, { attempt: RUN, code: "in-progress", message: "Busy" }),
      );

      await expect(
        start({ extensionId: "e/1", planId: "plan-1" }),
      ).resolves.toEqual({ kind: "in-progress", message: "Busy", run: RUN });
    });

    test("sync posts without a body to the run and returns it", async () => {
      const received = serveJson(RUN);

      await expect(syncRun(RUN_IDS)).resolves.toEqual(RUN);
      expect(received.request).toMatchObject({
        body: "",
        method: "POST",
        path: `${path}/r%2F1/sync`,
      });
      expect(received.request?.headers.get("x-ac-url")).toBe(
        "https://commerce.example.com",
      );
    });

    test("sync returns the run that CAMS read for a run that is no longer open", async () => {
      const calls = serveInOrder("post", `${path}/r%2F1/sync`, [
        () =>
          problem(409, {
            attempt: SUCCEEDED,
            code: "attempt-not-open",
            detail:
              "The attempt is not the open attempt, so nothing was synced.",
            retryable: false,
          }),
      ]);

      await expect(syncRun(RUN_IDS)).resolves.toEqual(SUCCEEDED);
      expect(calls.count).toBe(1);
    });

    test("sync throws a conflict error for a run that is not open and that CAMS could not read", async () => {
      serve(() =>
        problem(409, {
          code: "attempt-not-open",
          detail: "Not open",
          retryable: false,
        }),
      );

      await expect(syncRun(RUN_IDS)).rejects.toMatchObject({
        code: "attempt-not-open",
        constructor: CamsConflictError,
        origin: "service",
      });
    });

    test("sync throws for a run the app does not know", async () => {
      serve(() =>
        appError(404, { code: "attempt-not-found", message: "No attempt" }),
      );

      await expect(syncRun(RUN_IDS)).rejects.toMatchObject({
        code: "attempt-not-found",
        message: "No attempt",
        retryable: false,
        status: 404,
      });
    });

    test("sync is not retried, even when the client retries POST requests", async () => {
      let requests = 0;
      serve(() => {
        requests += 1;
        return HttpResponse.json({}, { status: 502 });
      });
      const retryingClient = createInstanceClient({
        retry: { delay: () => 0, limit: 2, methods: ["post"] },
      });

      await expect(retryingClient[syncName](RUN_IDS)).rejects.toMatchObject({
        status: 502,
      });
      expect(requests).toBe(1);
    });

    test("follow yields each run until it succeeds and syncs again after a failure that can pass", async () => {
      const calls = serveInOrder("post", `${path}/r%2F1/sync`, [
        () => HttpResponse.json({ ...RUN, status: "pending" }),
        () =>
          problem(502, {
            code: "upstream-app",
            detail: "The app did not answer.",
            retryable: true,
          }),
        () => HttpResponse.json(RUN),
        () => HttpResponse.json(SUCCEEDED),
        () => HttpResponse.json(RUN),
      ]);

      await expect(
        collect(follow(RUN_IDS, { pollInterval: 0 })),
      ).resolves.toEqual([{ ...RUN, status: "pending" }, RUN, SUCCEEDED]);
      expect(calls.count).toBe(4);
    });

    test("follow ends with the finished run that a 409 attempt-not-open carries", async () => {
      serveInOrder("post", `${path}/r%2F1/sync`, [
        () => HttpResponse.json(RUN),
        () =>
          problem(409, {
            attempt: { ...RUN, status: "failed" },
            code: "attempt-not-open",
            detail: "Not open",
            retryable: false,
          }),
      ]);

      await expect(
        collect(follow(RUN_IDS, { pollInterval: 0 })),
      ).resolves.toEqual([RUN, { ...RUN, status: "failed" }]);
    });

    test("follow throws a failure that repeating cannot fix", async () => {
      serveInOrder("post", `${path}/r%2F1/sync`, [
        () => HttpResponse.json(RUN),
        () =>
          problem(403, {
            code: "commerce-access-denied",
            detail: "No access to the instance.",
          }),
      ]);
      const seen: unknown[] = [];

      await expect(async () => {
        for await (const run of follow(RUN_IDS, { pollInterval: 0 })) {
          seen.push(run);
        }
      }).rejects.toMatchObject({
        code: "commerce-access-denied",
        constructor: CamsClientError,
      });
      expect(seen).toEqual([RUN]);
    });

    test("follow stops with the reason of the signal while it waits", async () => {
      const calls = serveInOrder("post", `${path}/r%2F1/sync`, [
        () => HttpResponse.json(RUN),
      ]);
      const controller = new AbortController();
      const reason = new Error("Stopped");

      await expect(async () => {
        for await (const _ of follow(RUN_IDS, {
          pollInterval: 60_000,
          signal: controller.signal,
        })) {
          controller.abort(reason);
        }
      }).rejects.toBe(reason);
      expect(calls.count).toBe(1);
    });

    test("get reads the run without syncing it", async () => {
      const received = serveJson(RUN);

      await expect(getRun(RUN_IDS)).resolves.toEqual(RUN);
      expect(received.request).toMatchObject({
        method: "GET",
        path: `${path}/r%2F1`,
      });
      expect(received.request?.headers.get("x-ac-env")).toBe("paas");
    });

    test.each([
      ["an unknown status", { ...RUN, status: "done" }],
      ["no id", { ...RUN, id: undefined }],
      [
        "a step without a name",
        { ...RUN, step: { ...RUN.step, name: undefined } },
      ],
      ["an error without a key", { ...RUN, error: { message: "Failed" } }],
      ["a result without a version", { ...RUN, result: { snapshotId: "s" } }],
    ])("rejects a run with %s", async (_, run) => {
      serveJson(run);

      await expect(getRun(RUN_IDS)).rejects.toThrow("unexpected answer");
    });

    test("rejects a preview without a plan", async () => {
      serveJson(VALIDATION);

      await expect(preview({ extensionId: "e/1" })).rejects.toThrow(
        "unexpected answer",
      );
    });
  },
);

describe("refusals", () => {
  test.each([
    ["previewInstallation", "already-current"],
    ["previewInstallation", "not-associated"],
    ["previewInstallation", "not-installable"],
    ["startInstallation", "already-current"],
    ["startInstallation", "not-associated"],
    ["startInstallation", "not-installable"],
    ["previewUninstallation", "not-associated"],
    ["startUninstallation", "not-associated"],
    ["startUninstallation", "not-installed"],
    ["startUninstallation", "nothing-to-uninstall"],
    ["previewUpgrade", "already-current"],
    ["previewUpgrade", "not-associated"],
    ["previewUpgrade", "not-installed"],
    ["previewUpgrade", "upgrade-conflict"],
    ["startUpgrade", "not-installed"],
    ["startUpgrade", "upgrade-conflict"],
  ] as const)("%s returns %s", async (call, code) => {
    serve(() => problem(409, { code, detail: "Refused", retryable: false }));

    await expect(
      client[call]({ extensionId: "e/1", planId: "plan-1" }),
    ).resolves.toEqual({ kind: code, message: "Refused" });
  });

  test.each(["startInstallation", "startUpgrade"] as const)(
    "%s returns the fields that the configuration is missing",
    async (call) => {
      serve(() =>
        appError(409, {
          code: "missing-required-configuration",
          fields: ["apiKey"],
          message: "Required global configuration is missing: apiKey.",
        }),
      );

      await expect(
        client[call]({ extensionId: "e/1", planId: "plan-1" }),
      ).resolves.toEqual({
        fields: ["apiKey"],
        kind: "missing-required-configuration",
        message: "Required global configuration is missing: apiKey.",
      });
    },
  );
});

describe("previewUninstallation", () => {
  test("returns no-plan for a 204", async () => {
    serveNoContent();

    await expect(
      client.previewUninstallation({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "no-plan" });
  });
});
