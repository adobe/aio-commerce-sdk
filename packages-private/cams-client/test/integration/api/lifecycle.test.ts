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

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import {
  createCamsAppError,
  createCamsProblem,
  SAMPLE_BLOCKING_ISSUE,
  SAMPLE_EXTENSION,
  SAMPLE_PLAN_PREVIEW,
  SAMPLE_RUN,
  SAMPLE_VALIDATION,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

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
const RUN_IDS = { extensionId: "ext-1", runId: "run-1" };
const SUCCEEDED = {
  ...SAMPLE_RUN,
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

describe("the lifecycle calls", () => {
  test.each([
    {
      follow: client.followInstallationRun,
      get: client.getInstallationRun,
      name: "installation",
      path: "/v1/extensions/e%2F1/installation",
      preview: client.previewInstallation,
      start: client.startInstallation,
      sync: client.syncInstallationRun,
    },
    {
      follow: client.followUninstallationRun,
      get: client.getUninstallationRun,
      name: "uninstallation",
      path: "/v1/extensions/e%2F1/uninstallation",
      preview: client.previewUninstallation,
      start: client.startUninstallation,
      sync: client.syncUninstallationRun,
    },
    {
      follow: client.followUpgradeRun,
      get: client.getUpgradeRun,
      name: "upgrade",
      path: "/v1/extensions/e%2F1/upgrades",
      preview: client.previewUpgrade,
      start: client.startUpgrade,
      sync: client.syncUpgradeRun,
    },
  ] as const)(
    "the $name calls go to $path",
    async ({ follow, get, path, preview, start, sync }) => {
      const received = serve(
        () => HttpResponse.json(SAMPLE_PLAN_PREVIEW),
        () => HttpResponse.json(SAMPLE_RUN, { status: 202 }),
        () => HttpResponse.json(SUCCEEDED),
        () => HttpResponse.json(SUCCEEDED),
        () => HttpResponse.json(SAMPLE_RUN),
      );
      const ids = { extensionId: "e/1", runId: "r/1" };

      await expect(preview({ extensionId: "e/1" })).resolves.toEqual({
        kind: "planned",
        preview: SAMPLE_PLAN_PREVIEW,
      });
      await expect(
        start({ extensionId: "e/1", planId: "plan-1" }),
      ).resolves.toEqual({ kind: "started", run: SAMPLE_RUN });
      await expect(sync(ids)).resolves.toEqual(SUCCEEDED);
      await expect(collect(follow(ids))).resolves.toEqual([SUCCEEDED]);
      await expect(get(ids)).resolves.toEqual(SAMPLE_RUN);

      expect(received).toMatchObject([
        { body: "", method: "POST", path: `${path}/preview` },
        { body: '{"planId":"plan-1"}', method: "POST", path },
        { body: "", method: "POST", path: `${path}/r%2F1/sync` },
        { body: "", method: "POST", path: `${path}/r%2F1/sync` },
        { body: "", method: "GET", path: `${path}/r%2F1` },
      ]);
    },
  );

  test.each([
    ["installation", client.previewInstallation],
    ["uninstallation", client.previewUninstallation],
  ] as const)(
    "the %s preview returns no-plan for a 204",
    async (_, preview) => {
      serveNoContent();

      await expect(preview({ extensionId: "ext-1" })).resolves.toEqual({
        kind: "no-plan",
      });
    },
  );

  test.each([
    {
      answer: () =>
        createCamsProblem("not-installable", { detail: "Already installed." }),
      call: () => client.previewInstallation({ extensionId: "ext-1" }),
      expected: { kind: "not-installable", message: "Already installed." },
      name: "previewInstallation",
    },
    {
      answer: () =>
        createCamsAppError("missing-required-configuration", {
          fields: ["api-key"],
          message:
            "Required global configuration is missing for install: api-key.",
        }),
      call: () =>
        client.startInstallation({ extensionId: "ext-1", planId: "plan-1" }),
      expected: {
        fields: ["api-key"],
        kind: "missing-required-configuration",
        message:
          "Required global configuration is missing for install: api-key.",
      },
      name: "startInstallation",
    },
    {
      answer: () =>
        createCamsProblem("not-associated", { detail: "Not associated." }),
      call: () => client.previewUninstallation({ extensionId: "ext-1" }),
      expected: { kind: "not-associated", message: "Not associated." },
      name: "previewUninstallation",
    },
    {
      answer: () =>
        createCamsProblem("nothing-to-uninstall", {
          detail: "Start without a plan.",
        }),
      call: () =>
        client.startUninstallation({ extensionId: "ext-1", planId: "plan-1" }),
      expected: {
        kind: "nothing-to-uninstall",
        message: "Start without a plan.",
      },
      name: "startUninstallation",
    },
    {
      answer: () =>
        createCamsProblem("upgrade-conflict", {
          detail: "An upgrade runs.",
          retryable: true,
        }),
      call: () => client.previewUpgrade({ extensionId: "ext-1" }),
      expected: { kind: "upgrade-conflict", message: "An upgrade runs." },
      name: "previewUpgrade",
    },
    {
      answer: () =>
        createCamsAppError("stale-plan", { message: "The plan is stale." }),
      call: () =>
        client.startUpgrade({ extensionId: "ext-1", planId: "plan-1" }),
      expected: { kind: "stale-plan", message: "The plan is stale." },
      name: "startUpgrade",
    },
  ])(
    "$name returns the $expected.kind refusal",
    async ({ answer, call, expected }) => {
      serve(answer);

      await expect(call()).resolves.toEqual(expected);
    },
  );
});

describe("a refusal with details", () => {
  const start = () =>
    client.startInstallation({ extensionId: "ext-1", planId: "plan-1" });

  test.each([
    {
      details: { attempt: { ...SAMPLE_RUN, operation: "upgrade" } },
      expected: {
        kind: "in-progress",
        run: { ...SAMPLE_RUN, operation: "upgrade" },
      },
      name: "in-progress with the run the app names",
    },
    {
      details: {},
      expected: { kind: "in-progress", run: null },
      name: "in-progress without a run",
    },
    {
      details: { attempt: { id: 1 } },
      expected: { kind: "in-progress", run: null },
      name: "in-progress with a run it cannot read",
    },
    {
      details: { issues: [SAMPLE_BLOCKING_ISSUE] },
      expected: { issues: [SAMPLE_BLOCKING_ISSUE], kind: "plan-blocked" },
      name: "plan-blocked with its issues",
    },
  ])("reads $name", async ({ details, expected }) => {
    serve(() =>
      createCamsAppError(expected.kind, { message: "Refused", ...details }),
    );

    await expect(start()).resolves.toEqual({ message: "Refused", ...expected });
  });

  test.each([
    { code: "plan-blocked", name: "plan-blocked without its issues" },
    {
      code: "missing-required-configuration",
      name: "missing-required-configuration without its fields",
    },
  ])("throws for $name", async ({ code }) => {
    serve(() => createCamsAppError(code, { message: "Refused" }));
    const call = start();

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      cause: expect.any(CommerceSdkValidationError),
    });
  });
});

describe("previewInstallation", () => {
  test("returns the validation of an app without lifecycle plans", async () => {
    serveJson(SAMPLE_VALIDATION);

    await expect(
      client.previewInstallation({ extensionId: "ext-1" }),
    ).resolves.toEqual({ kind: "validated", validation: SAMPLE_VALIDATION });
  });

  test("throws for a plan that does not have the expected shape", async () => {
    serveJson({ ...SAMPLE_VALIDATION, plan: { id: "plan-1" } });

    await expect(
      client.previewInstallation({ extensionId: "ext-1" }),
    ).rejects.toThrow(CamsClientError);
  });
});

describe("starting without a plan", () => {
  /** A run of an app without lifecycle plans, as CAMS wraps it in the answer to the start. */
  const UNPLANNED_RUN = {
    completedAt: null,
    error: null,
    id: "run-1",
    startedAt: "2026-01-01T00:00:00Z",
    status: "in-progress",
    step: {
      children: [],
      id: "root",
      meta: { description: null, label: "Installation" },
      name: "installation",
      path: [],
      status: "in-progress",
    },
  };

  test.each([
    ["installation", client.startInstallation],
    ["uninstallation", client.startUninstallation],
  ] as const)(
    "sends no body and returns the run that the %s answer wraps",
    async (key, start) => {
      const received = serve(() =>
        HttpResponse.json({ [key]: UNPLANNED_RUN }, { status: 202 }),
      );

      await expect(start({ extensionId: "ext-1" })).resolves.toEqual({
        kind: "started",
        run: UNPLANNED_RUN,
      });
      expect(received).toMatchObject([
        { body: "", method: "POST", path: `/v1/extensions/ext-1/${key}` },
      ]);
    },
  );

  test("returns the installed extension when there was nothing to run", async () => {
    serveJson(SAMPLE_EXTENSION);

    await expect(
      client.startInstallation({ extensionId: "ext-1" }),
    ).resolves.toEqual({ extension: SAMPLE_EXTENSION, kind: "installed" });
  });

  test("returns the uninstalled extension when there was nothing to run", async () => {
    const uninstalled = { ...SAMPLE_EXTENSION, currentStatus: "UNINSTALLED" };
    serveJson({ extension: uninstalled });

    await expect(
      client.startUninstallation({ extensionId: "ext-1" }),
    ).resolves.toEqual({ extension: uninstalled, kind: "uninstalled" });
  });
});

describe("getLatestUpgradeRun", () => {
  test("gets the latest upgrade run", async () => {
    const received = serveJson(SAMPLE_RUN);

    await expect(
      client.getLatestUpgradeRun({ extensionId: "ext-1" }),
    ).resolves.toEqual(SAMPLE_RUN);
    expect(received).toMatchObject([
      { method: "GET", path: "/v1/extensions/ext-1/upgrades" },
    ]);
  });

  test("returns null for a 204", async () => {
    serveNoContent();

    await expect(
      client.getLatestUpgradeRun({ extensionId: "ext-1" }),
    ).resolves.toBeNull();
  });
});

describe("syncing a run", () => {
  test("returns the run that a 409 attempt-not-open carries", async () => {
    serve(() =>
      createCamsProblem("attempt-not-open", {
        attempt: SUCCEEDED,
        detail: "The attempt is not the open attempt, so nothing was synced.",
        retryable: false,
      }),
    );

    await expect(client.syncUpgradeRun(RUN_IDS)).resolves.toEqual(SUCCEEDED);
  });

  test("throws a conflict error for an attempt-not-open without the run", async () => {
    serve(() =>
      createCamsProblem("attempt-not-open", {
        detail: "Not open",
        retryable: false,
      }),
    );

    const call = client.syncUpgradeRun(RUN_IDS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      code: "attempt-not-open",
      status: 409,
    });
  });

  test("is not retried, even when the client retries POST requests", async () => {
    const received = serve(() => HttpResponse.json({}, { status: 502 }));
    const retryingClient = createInstanceClient({
      retry: { delay: () => 0, limit: 2, methods: ["post"] },
    });

    await expect(retryingClient.syncUpgradeRun(RUN_IDS)).rejects.toMatchObject({
      status: 502,
    });
    expect(received).toHaveLength(1);
  });
});

describe("following a run", () => {
  test("yields each run until it finishes", async () => {
    const received = serve(
      () => HttpResponse.json({ ...SAMPLE_RUN, status: "pending" }),
      () => HttpResponse.json(SAMPLE_RUN),
      () => HttpResponse.json(SUCCEEDED),
      () => HttpResponse.json(SAMPLE_RUN),
    );

    await expect(
      collect(client.followUpgradeRun(RUN_IDS, { pollInterval: 0 })),
    ).resolves.toEqual([
      { ...SAMPLE_RUN, status: "pending" },
      SAMPLE_RUN,
      SUCCEEDED,
    ]);
    expect(received).toHaveLength(3);
  });

  test("waits 2 seconds between two syncs by default", async () => {
    vi.useFakeTimers({
      now: 0,
      toFake: ["Date", "setTimeout", "clearTimeout"],
    });
    try {
      serve(
        () => HttpResponse.json(SAMPLE_RUN),
        () => HttpResponse.json(SUCCEEDED),
      );
      const syncedAt: number[] = [];
      const runs = client
        .followUpgradeRun(RUN_IDS, {
          hooks: { beforeRequest: [() => void syncedAt.push(Date.now())] },
        })
        [Symbol.asyncIterator]();
      await runs.next();

      const next = runs.next();
      await vi.advanceTimersByTimeAsync(2000);

      expect(syncedAt).toEqual([0, 2000]);
      await next;
    } finally {
      vi.useRealTimers();
    }
  });

  test("syncs again after a failure that can pass", async () => {
    const received = serve(
      () =>
        createCamsProblem(
          "upstream-app",
          { detail: "The app did not answer.", retryable: true },
          502,
        ),
      () => HttpResponse.json(SUCCEEDED),
    );

    await expect(
      collect(client.followUpgradeRun(RUN_IDS, { pollInterval: 0 })),
    ).resolves.toEqual([SUCCEEDED]);
    expect(received).toHaveLength(2);
  });

  test("throws the tenth failure in a row that can pass", async () => {
    const received = serve(() => HttpResponse.json({}, { status: 502 }));
    const onRetry = vi.fn<(error: CamsClientError, failures: number) => void>();

    const runs = collect(
      client.followUpgradeRun(RUN_IDS, { onRetry, pollInterval: 0 }),
    );

    await expect(runs).rejects.toBeInstanceOf(CamsClientError);
    await expect(runs).rejects.toMatchObject({ status: 502 });
    expect(received).toHaveLength(10);
    expect(onRetry).toHaveBeenCalledTimes(9);
    expect(onRetry).toHaveBeenLastCalledWith(expect.any(CamsClientError), 9);
  });

  test("counts the failures in a row again from zero after each sync that succeeds", async () => {
    const badGateway = () => HttpResponse.json({}, { status: 502 });
    serve(
      badGateway,
      badGateway,
      () => HttpResponse.json(SAMPLE_RUN),
      badGateway,
      badGateway,
      () => HttpResponse.json(SUCCEEDED),
    );

    await expect(
      collect(
        client.followUpgradeRun(RUN_IDS, {
          maxConsecutiveFailures: 3,
          pollInterval: 0,
        }),
      ),
    ).resolves.toEqual([SAMPLE_RUN, SUCCEEDED]);
  });

  test("ends with the finished run that a 409 attempt-not-open carries", async () => {
    const failed = { ...SAMPLE_RUN, status: "failed" };
    serve(
      () => HttpResponse.json(SAMPLE_RUN),
      () =>
        createCamsProblem("attempt-not-open", {
          attempt: failed,
          detail: "Not open",
          retryable: false,
        }),
    );

    await expect(
      collect(client.followUpgradeRun(RUN_IDS, { pollInterval: 0 })),
    ).resolves.toEqual([SAMPLE_RUN, failed]);
  });

  test("throws a failure that repeating cannot fix", async () => {
    serve(
      () => HttpResponse.json(SAMPLE_RUN),
      () =>
        createCamsProblem(
          "commerce-access-denied",
          { detail: "No access to the instance." },
          403,
        ),
    );
    const seen: unknown[] = [];

    const following = (async () => {
      for await (const run of client.followUpgradeRun(RUN_IDS, {
        pollInterval: 0,
      })) {
        seen.push(run);
      }
    })();

    await expect(following).rejects.toBeInstanceOf(CamsClientError);
    await expect(following).rejects.toMatchObject({
      code: "commerce-access-denied",
    });
    expect(seen).toEqual([SAMPLE_RUN]);
  });

  test("stops with the reason of the signal while it waits", async () => {
    const received = serve(() => HttpResponse.json(SAMPLE_RUN));
    const controller = new AbortController();
    const reason = new Error("Stopped");

    await expect(async () => {
      for await (const _ of client.followUpgradeRun(RUN_IDS, {
        pollInterval: 60_000,
        signal: controller.signal,
      })) {
        setTimeout(() => controller.abort(reason), 0);
      }
    }).rejects.toBe(reason);
    expect(received).toHaveLength(1);
  });
});
