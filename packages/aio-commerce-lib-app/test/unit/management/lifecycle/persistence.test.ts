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

import { StaleLifecycleAttemptError } from "#management/lifecycle/errors";
import {
  persistApplyFailure,
  persistProgress,
  persistSuccess,
} from "#management/lifecycle/persistence";
import { CURRENT_STATE_KEY } from "#management/lifecycle/state";
import {
  createMockFailedState,
  createMockInProgressState,
  createMockSucceededState,
} from "#test/fixtures/installation";
import {
  createMockLifecycleAttempt,
  createMockLifecyclePlan,
  createMockLifecycleStore,
  createMockOrchestrationState,
} from "#test/fixtures/lifecycle";

import type {
  AppStateSnapshot,
  OrchestrationState,
} from "#management/common/orchestration";

const plan = createMockLifecyclePlan();

describe("persistProgress", () => {
  test("records in-progress data and step tree on top of the given state without reading it", async () => {
    const attempt = createMockLifecycleAttempt({ plan });
    const state = createMockOrchestrationState({
      baselineSnapshotId: "snapshot-1",
      latestAttempt: attempt,
    });
    const store = createMockLifecycleStore<OrchestrationState>();
    const progressState = createMockInProgressState({
      data: { foo: "bar" },
      id: "installation-1",
    });

    await persistProgress(store, state, attempt, progressState);

    expect(store.get).not.toHaveBeenCalled();
    expect(await store.get(CURRENT_STATE_KEY)).toMatchObject({
      baselineSnapshotId: "snapshot-1",
      latestAttempt: {
        data: { foo: "bar" },
        id: "attempt-1",
        progress: progressState.step,
        status: "in-progress",
      },
    });
  });

  test("throws without writing when the attempt is past its execution deadline", async () => {
    const attempt = createMockLifecycleAttempt({
      executionDeadline: "2020-01-01T00:00:00.000Z",
      plan,
    });
    const state = createMockOrchestrationState({ latestAttempt: attempt });
    const store = createMockLifecycleStore({ initial: state });
    const progressState = createMockInProgressState({ id: "installation-1" });

    await expect(
      persistProgress(store, state, attempt, progressState),
    ).rejects.toBeInstanceOf(StaleLifecycleAttemptError);
    expect(store.put).not.toHaveBeenCalled();
  });
});

describe("persistApplyFailure", () => {
  test("maps the workflow error onto a failed attempt and persists it", async () => {
    const attempt = createMockLifecycleAttempt({ plan });
    const state = createMockOrchestrationState({ latestAttempt: attempt });
    const store = createMockLifecycleStore({ initial: state });
    const workflow = createMockFailedState({ id: "installation-1" });

    const failed = await persistApplyFailure(store, state, attempt, workflow);

    expect(failed).toMatchObject({
      failure: {
        key: workflow.error.key,
        message: workflow.error.message,
        path: workflow.error.path,
      },
      status: "failed",
    });

    expect(await store.get(CURRENT_STATE_KEY)).toMatchObject({
      latestAttempt: failed,
    });
  });

  test("preserves the failure payload in the returned and persisted attempt", async () => {
    const attempt = createMockLifecycleAttempt({ plan });
    const state = createMockOrchestrationState({ latestAttempt: attempt });
    const store = createMockLifecycleStore({ initial: state });
    const workflow = createMockFailedState({
      error: {
        key: "STEP_EXECUTION_FAILED",
        message: "Resource update failed",
        path: ["root", "resource"],
        payload: { operationId: "operation-1" },
      },
    });

    const failed = await persistApplyFailure(store, state, attempt, workflow);
    expect(failed).toMatchObject({
      failure: { payload: { operationId: "operation-1" } },
    });

    expect(await store.get(CURRENT_STATE_KEY)).toMatchObject({
      latestAttempt: {
        failure: { payload: { operationId: "operation-1" } },
      },
    });
  });
});

describe("persistSuccess", () => {
  test("captures a new snapshot and points the baseline at it", async () => {
    const attempt = createMockLifecycleAttempt({ plan });
    const state = createMockOrchestrationState({ latestAttempt: attempt });
    const stateStore = createMockLifecycleStore({ initial: state });
    const snapshotStore = createMockLifecycleStore<AppStateSnapshot>();
    const workflow = createMockSucceededState({
      data: { remoteId: "resource-1" },
      id: "installation-1",
    });

    const succeeded = await persistSuccess(
      { snapshotStore, stateStore },
      state,
      attempt,
      workflow,
    );

    expect.assert(
      succeeded.status === "succeeded" && succeeded.result,
      "Expected a succeeded attempt",
    );

    const { snapshotId } = succeeded.result;
    const snapshot = await snapshotStore.get(snapshotId);
    expect(snapshot).toMatchObject({
      config: plan.target?.config,
      data: { remoteId: "resource-1" },
    });

    expect(succeeded.result).toEqual({
      appVersion: "2.0.0",
      snapshotId,
    });

    expect(await stateStore.get(CURRENT_STATE_KEY)).toMatchObject({
      baselineSnapshotId: snapshotId,
      latestAttempt: succeeded,
    });
  });
});
