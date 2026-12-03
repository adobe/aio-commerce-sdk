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

import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  parseLifecycleTimelineQuery,
  readLifecycleTimeline,
} from "#actions/app-data/app-lifecycle";
import { appDataRuntimeAction } from "#actions/app-data/index";
import { createRuntimeActionParams } from "#test/fixtures/actions";

import type {
  LifecycleAttempt,
  LifecyclePlan,
  OrchestrationState,
} from "#management/common/orchestration";

const { attemptGetMock, requireDeveloperAccessMock, stateGetMock } = vi.hoisted(
  () => ({
    attemptGetMock: vi.fn(),
    requireDeveloperAccessMock: vi.fn(),
    stateGetMock: vi.fn(),
  }),
);

vi.mock("#management/lifecycle/storage", () => ({
  createLifecycleAttemptStore: () => Promise.resolve({ get: attemptGetMock }),
  createOrchestrationStateStore: () => Promise.resolve({ get: stateGetMock }),
}));

vi.mock("#actions/app-data/developer-access", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireDeveloperAccess: requireDeveloperAccessMock,
}));

const HEADERS = {
  authorization: "Bearer token",
  "x-api-key": "exc_app",
  "x-gw-ims-org-id": "org@AdobeOrg",
};

const FUTURE = "2999-01-01T00:00:00.000Z";
const PAST = "2000-01-01T00:00:00.000Z";

function makePlan(overrides: Partial<LifecyclePlan> = {}): LifecyclePlan {
  return {
    actionVersion: "1",
    domains: [
      {
        operations: [
          {
            after: { secret: "x" },
            before: null,
            id: "op-1",
            itemRefs: [],
            kind: "add",
            label: "Create webhook",
            reason: "change",
          },
        ],
        path: ["webhooks"],
      },
    ],
    id: "plan-1",
    issues: [],
    operation: "install",
    previousPlanId: null,
    source: null,
    target: { appVersion: "1.0.0", config: {} },
    ...overrides,
  } as LifecyclePlan;
}

function makeAttempt(
  id: string,
  previousAttemptId: string | null,
  overrides: Record<string, unknown> = {},
): LifecycleAttempt {
  return {
    activations: { start: "act-1" },
    completedAt: "2026-01-01T00:01:00.000Z",
    data: { secret: "value" },
    executionDeadline: FUTURE,
    id,
    operation: "install",
    plan: makePlan(),
    previousAttemptId,
    progress: {
      children: [],
      id: "root",
      meta: { label: "Install" },
      name: "root",
      path: [],
      status: "succeeded",
    },
    result: { appVersion: "1.0.0", snapshotId: "snap-1" },
    startedAt: "2026-01-01T00:00:00.000Z",
    status: "succeeded",
    ...overrides,
  } as LifecycleAttempt;
}

function stateWith(latestAttempt: LifecycleAttempt | null): OrchestrationState {
  return { baselineSnapshotId: "snap-1", latestAttempt, pendingPlan: null };
}

describe("parseLifecycleTimelineQuery", () => {
  test("defaults the limit to 20", () => {
    expect(parseLifecycleTimelineQuery({})).toEqual({ limit: 20 });
  });

  test("accepts a limit from 1 to 50", () => {
    expect(parseLifecycleTimelineQuery({ limit: "50" })).toEqual({ limit: 50 });
  });

  test.each(["0", "51", "abc", "1.5"])("rejects the limit %s", (limit) => {
    const parsed = parseLifecycleTimelineQuery({ limit });
    expect(parsed.error).toMatchObject({
      error: { body: { code: "invalid-lifecycle-query" }, statusCode: 400 },
    });
  });
});

describe("readLifecycleTimeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("returns an empty timeline when the app has no state", async () => {
    stateGetMock.mockResolvedValue(null);

    await expect(readLifecycleTimeline({ limit: 20 })).resolves.toEqual({
      attempts: [],
      baselineSnapshotId: null,
      hasMore: false,
      isBroken: false,
      pendingPlan: null,
    });
  });

  test("walks the previous attempts newest first", async () => {
    const failed = makeAttempt("a-2", "a-1", {
      failure: { key: "STEP_FAILED", message: "Boom", path: ["webhooks"] },
      operation: "upgrade",
      status: "failed",
    });
    stateGetMock.mockResolvedValue(stateWith(failed));
    attemptGetMock.mockResolvedValueOnce(makeAttempt("a-1", null));

    const timeline = await readLifecycleTimeline({ limit: 20 });

    expect(attemptGetMock).toHaveBeenCalledWith("a-1");
    expect(timeline.attempts.map((a) => a.id)).toEqual(["a-2", "a-1"]);
    expect(timeline.attempts[0]).toMatchObject({
      failure: { key: "STEP_FAILED", message: "Boom", path: ["webhooks"] },
      result: null,
      status: "failed",
    });
    expect(timeline.attempts[1]).toMatchObject({
      failure: null,
      result: { appVersion: "1.0.0", snapshotId: "snap-1" },
    });
    expect(timeline).toMatchObject({ hasMore: false, isBroken: false });
  });

  test("strips the workflow data, target config and operation values", async () => {
    stateGetMock.mockResolvedValue(stateWith(makeAttempt("a-1", null)));

    const [attempt] = (await readLifecycleTimeline({ limit: 20 })).attempts;

    expect(attempt).not.toHaveProperty("data");
    expect(attempt?.plan).toMatchObject({
      domains: [
        {
          operations: [
            {
              id: "op-1",
              kind: "add",
              label: "Create webhook",
              reason: "change",
            },
          ],
          path: ["webhooks"],
        },
      ],
      fromVersion: null,
      toVersion: "1.0.0",
    });
    expect(JSON.stringify(attempt)).not.toContain("secret");
  });

  test("diffs the target config against the previous attempt", async () => {
    const config = (value: unknown) =>
      makePlan({ target: { appVersion: "1.1.0", config: value } } as never);
    stateGetMock.mockResolvedValue(
      stateWith(
        makeAttempt("a-2", "a-1", {
          plan: config({ a: 1, b: { c: [1, 2] }, d: "new" }),
        }),
      ),
    );
    attemptGetMock.mockResolvedValueOnce(
      makeAttempt("a-1", null, {
        plan: config({ a: 2, b: { c: [1] }, e: true }),
      }),
    );

    const [latest, first] = (await readLifecycleTimeline({ limit: 20 }))
      .attempts;

    expect(first?.configDiff).toBeNull();
    expect(latest?.configDiff).toEqual({
      changes: [
        { after: 1, before: 2, kind: "update", path: "a" },
        { after: 2, kind: "add", path: "b.c[1]" },
        { after: "new", kind: "add", path: "d" },
        { before: true, kind: "remove", path: "e" },
      ],
      truncated: false,
    });
  });

  test("compares the oldest returned attempt with the one beyond the limit", async () => {
    stateGetMock.mockResolvedValue(
      stateWith(
        makeAttempt("a-2", "a-1", {
          plan: makePlan({
            target: { appVersion: "2", config: { v: 2 } },
          } as never),
        }),
      ),
    );
    attemptGetMock.mockResolvedValueOnce(
      makeAttempt("a-1", null, {
        plan: makePlan({
          target: { appVersion: "1", config: { v: 1 } },
        } as never),
      }),
    );

    const [attempt] = (await readLifecycleTimeline({ limit: 1 })).attempts;

    expect(attempt?.configDiff?.changes).toEqual([
      { after: 2, before: 1, kind: "update", path: "v" },
    ]);
  });

  test("stops at the limit and reports older attempts", async () => {
    stateGetMock.mockResolvedValue(stateWith(makeAttempt("a-2", "a-1")));
    attemptGetMock.mockResolvedValueOnce(makeAttempt("a-1", null));

    const timeline = await readLifecycleTimeline({ limit: 1 });

    expect(timeline.attempts).toHaveLength(1);
    expect(timeline.hasMore).toBe(true);
  });

  test("reports a broken chain when a previous attempt is missing", async () => {
    stateGetMock.mockResolvedValue(stateWith(makeAttempt("a-2", "a-1")));
    attemptGetMock.mockResolvedValueOnce(null);

    const timeline = await readLifecycleTimeline({ limit: 20 });

    expect(timeline.attempts).toHaveLength(1);
    expect(timeline).toMatchObject({ hasMore: false, isBroken: true });
  });

  test("flags a running attempt past its deadline as expired", async () => {
    stateGetMock.mockResolvedValue(
      stateWith(
        makeAttempt("a-1", null, {
          completedAt: undefined,
          executionDeadline: PAST,
          status: "in-progress",
        }),
      ),
    );

    const [attempt] = (await readLifecycleTimeline({ limit: 20 })).attempts;

    expect(attempt).toMatchObject({
      completedAt: null,
      expired: true,
      status: "in-progress",
    });
  });

  test("summarizes the pending plan", async () => {
    stateGetMock.mockResolvedValue({
      ...stateWith(null),
      pendingPlan: makePlan({
        id: "plan-2",
        operation: "upgrade",
        source: { appVersion: "1.0.0", snapshotId: "snap-1" },
      }),
    });

    const timeline = await readLifecycleTimeline({ limit: 20 });

    expect(timeline.pendingPlan).toMatchObject({
      fromVersion: "1.0.0",
      id: "plan-2",
      operation: "upgrade",
    });
  });
});

describe("GET /lifecycle/timeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("__OW_NAMESPACE", "1234-app-stage");
    requireDeveloperAccessMock.mockResolvedValue(null);
  });

  test("returns the timeline", async () => {
    stateGetMock.mockResolvedValue(stateWith(makeAttempt("a-1", null)));

    const result = await appDataRuntimeAction(
      createRuntimeActionParams({
        headers: HEADERS,
        path: "/lifecycle/timeline",
        query: "limit=5",
      }),
    );

    expect(result).toMatchObject({
      body: { attempts: [{ id: "a-1" }], hasMore: false },
      statusCode: 200,
    });
  });

  test("rejects an invalid limit", async () => {
    const result = await appDataRuntimeAction(
      createRuntimeActionParams({
        headers: HEADERS,
        path: "/lifecycle/timeline",
        query: "limit=500",
      }),
    );

    expect(result).toMatchObject({
      error: { body: { code: "invalid-lifecycle-query" }, statusCode: 400 },
    });
    expect(stateGetMock).not.toHaveBeenCalled();
  });
});
