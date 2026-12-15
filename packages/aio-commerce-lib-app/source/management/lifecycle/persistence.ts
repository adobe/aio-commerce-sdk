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

import { StaleLifecycleAttemptError } from "./errors";
import { CURRENT_STATE_KEY } from "./state";

import type {
  AppStateSnapshot,
  LifecycleAttempt,
  OrchestrationState,
} from "#management/common/orchestration";
import type {
  FailedWorkflowState,
  SucceededWorkflowState,
  WorkflowRunState,
} from "#management/common/workflow/types";
import type { LifecycleRuntime, LifecycleStore } from "./state";

/**
 * Persists execution progress for an attempt that is executing, on top of the state stored when it
 * started executing.
 *
 * @throws A {@link StaleLifecycleAttemptError} if the attempt is past its execution deadline.
 */
export async function persistProgress(
  stateStore: LifecycleStore<OrchestrationState>,
  state: OrchestrationState,
  attempt: LifecycleAttempt,
  progressState: WorkflowRunState,
): Promise<void> {
  // Past the deadline, another request may mark the attempt failed or start a new one.
  if (Date.parse(attempt.executionDeadline) <= Date.now()) {
    throw new StaleLifecycleAttemptError(attempt.id);
  }

  await stateStore.put(CURRENT_STATE_KEY, {
    ...state,
    latestAttempt: {
      ...attempt,
      data: progressState.data,
      progress: progressState.step,
      status: "in-progress",
    },
  });
}

/** Persists an apply failure as the attempt's terminal result. */
export async function persistApplyFailure(
  stateStore: LifecycleStore<OrchestrationState>,
  state: OrchestrationState,
  attempt: LifecycleAttempt,
  workflow: FailedWorkflowState,
): Promise<LifecycleAttempt> {
  const failed: LifecycleAttempt = {
    ...attempt,
    completedAt: workflow.completedAt,
    data: workflow.data,
    failure: {
      key: workflow.error.key,
      message: workflow.error.message,
      path: workflow.error.path,
      payload:
        workflow.error.payload && typeof workflow.error.payload === "object"
          ? workflow.error.payload
          : undefined,
    },
    progress: workflow.step,
    status: "failed",
  };

  await stateStore.put(CURRENT_STATE_KEY, {
    ...state,
    latestAttempt: failed,
  });

  return failed;
}

/**
 * Persists the terminal attempt state, with a new baseline snapshot when the attempt leaves the
 * app installed. Otherwise it clears the baseline.
 */
export async function persistSuccess(
  stores: Pick<LifecycleRuntime, "snapshotStore" | "stateStore">,
  state: OrchestrationState,
  attempt: LifecycleAttempt,
  workflow: SucceededWorkflowState,
): Promise<LifecycleAttempt> {
  const { target } = attempt.plan;
  if (!target) {
    return persistUninstalled(stores.stateStore, state, attempt, workflow);
  }

  const snapshot: AppStateSnapshot = {
    attemptId: attempt.id,
    config: target.config,
    createdAt: workflow.completedAt,
    data: workflow.data,
    id: crypto.randomUUID(),
  };

  await stores.snapshotStore.put(snapshot.id, snapshot);
  const succeeded: LifecycleAttempt = {
    ...attempt,
    completedAt: workflow.completedAt,
    data: workflow.data,
    progress: workflow.step,
    result: {
      appVersion: target.appVersion,
      snapshotId: snapshot.id,
    },
    status: "succeeded",
  };

  await stores.stateStore.put(CURRENT_STATE_KEY, {
    ...state,
    baselineSnapshotId: snapshot.id,
    latestAttempt: succeeded,
  });

  return succeeded;
}

/** Records a successful attempt that left nothing installed. The old snapshot stays stored for troubleshooting. */
async function persistUninstalled(
  stateStore: LifecycleStore<OrchestrationState>,
  state: OrchestrationState,
  attempt: LifecycleAttempt,
  workflow: SucceededWorkflowState,
): Promise<LifecycleAttempt> {
  const succeeded: LifecycleAttempt = {
    ...attempt,
    completedAt: workflow.completedAt,
    data: null,
    progress: workflow.step,
    result: null,
    status: "succeeded",
  };

  await stateStore.put(CURRENT_STATE_KEY, {
    ...state,
    baselineSnapshotId: null,
    latestAttempt: succeeded,
  });

  return succeeded;
}
