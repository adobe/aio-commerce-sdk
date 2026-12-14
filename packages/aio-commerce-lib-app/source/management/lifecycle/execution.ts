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

import { executePlannedWorkflow } from "#management/common/workflow/execute";
import { nowIsoString, pathsEqual } from "#management/common/workflow/utils";

import {
  InvalidExecutionDeadlineError,
  LifecycleAttemptActionVersionMismatchError,
  LifecycleAttemptAlreadyExecutingError,
  LifecycleAttemptNotFoundError,
  LifecycleBaselineNotFoundError,
} from "./errors";
import {
  persistApplyFailure,
  persistProgress,
  persistSuccess,
} from "./persistence";
import {
  CURRENT_STATE_KEY,
  normalizeExpiredAttempt,
  requireCurrentAttempt,
  requireState,
} from "./state";

import type {
  AppStateSnapshot,
  LifecycleAttempt,
  OrchestrationState,
} from "#management/common/orchestration";
import type { WorkflowHooks } from "#management/common/workflow/hooks";
import type { LifecycleContext } from "#management/common/workflow/step";
import type {
  FailedWorkflowState,
  InProgressWorkflowState,
  SucceededWorkflowState,
  WorkflowRunState,
} from "#management/common/workflow/types";
import type { LifecycleRuntime, LifecycleStore } from "./state";

/** Inputs used by the asynchronous lifecycle executor. */
export type ExecuteLifecycleAttemptOptions = Omit<
  LifecycleRuntime,
  "attemptStore" | "baselineProvider" | "planStore"
> & {
  actionVersion: string;
  attemptId: string;
  executionDeadline: string;

  /** Identifier of the OpenWhisk activation that executes the attempt. */
  activationId: string;
};

/**
 * Executes the current attempt once and persists its
 * terminal state and successful snapshot.
 */
export async function executeLifecycleAttempt(
  options: ExecuteLifecycleAttemptOptions,
): Promise<LifecycleAttempt> {
  const { logger } = options.lifecycleContext;

  let state = await requireState(options.stateStore);
  const currentAttempt = state.latestAttempt;

  if (!currentAttempt || currentAttempt.id !== options.attemptId) {
    throw new LifecycleAttemptNotFoundError(options.attemptId);
  }

  if (
    currentAttempt.status === "succeeded" ||
    currentAttempt.status === "failed"
  ) {
    return currentAttempt;
  }

  if (currentAttempt.status === "in-progress") {
    throw new LifecycleAttemptAlreadyExecutingError(currentAttempt.id);
  }

  if (currentAttempt.plan.actionVersion !== options.actionVersion) {
    return await failPendingAttempt(
      options,
      state,
      currentAttempt,
      new LifecycleAttemptActionVersionMismatchError(
        currentAttempt.plan.actionVersion,
      ),
    );
  }

  const executionDeadline = Date.parse(options.executionDeadline);
  if (!Number.isFinite(executionDeadline) || executionDeadline <= Date.now()) {
    return await failPendingAttempt(
      options,
      state,
      currentAttempt,
      new InvalidExecutionDeadlineError(options.executionDeadline),
    );
  }

  const { source } = currentAttempt.plan;
  const baseline = source?.snapshotId
    ? await options.snapshotStore.get(source.snapshotId)
    : null;

  if (source?.snapshotId && !baseline) {
    return await failPendingAttempt(
      options,
      state,
      currentAttempt,
      new LifecycleBaselineNotFoundError(),
    );
  }

  const attempt: LifecycleAttempt = {
    ...currentAttempt,
    activations: {
      ...currentAttempt.activations,
      execution: options.activationId,
    },
    executionDeadline: options.executionDeadline,
    status: "in-progress",
  };

  state = { ...state, latestAttempt: attempt };

  await options.stateStore.put(CURRENT_STATE_KEY, state);
  state = await normalizeExpiredAttempt(options.stateStore, state, logger);

  const { flush, hooks } = createProgressHooks(
    options.stateStore,
    state,
    attempt,
    logger,
  );

  let workflow: SucceededWorkflowState | FailedWorkflowState;
  try {
    workflow = await executePlan(options, attempt, baseline, hooks);
  } finally {
    // A progress save that lands after the terminal state would overwrite it.
    await flush();
  }

  state = await requireCurrentAttempt(options.stateStore, attempt.id);
  if (workflow.status === "failed") {
    return persistApplyFailure(options.stateStore, state, attempt, workflow);
  }

  return persistSuccess(options, state, attempt, workflow);
}

/**
 * Records a pending attempt that cannot start as failed, logs it, then throws why.
 *
 * @param options - The execution options, with the orchestration state store and the logger.
 * @param state - The current orchestration state.
 * @param attempt - The pending attempt.
 * @param error - Why the attempt cannot start.
 */
async function failPendingAttempt(
  options: Pick<
    ExecuteLifecycleAttemptOptions,
    "lifecycleContext" | "stateStore"
  >,
  state: OrchestrationState,
  attempt: LifecycleAttempt,
  error: Error,
): Promise<never> {
  const { stateStore, lifecycleContext } = options;
  const { logger } = lifecycleContext;

  // A pending attempt counts as in progress, so leaving it would block every request until its deadline.
  await stateStore.put(CURRENT_STATE_KEY, {
    ...state,
    latestAttempt: {
      ...attempt,
      completedAt: nowIsoString(),
      failure: {
        key: "LIFECYCLE_START_FAILED",
        message: error.message,
        path: [],
      },
      status: "failed",
    },
  });

  logger.error(
    `The ${attempt.operation} attempt ${attempt.id} could not start and was marked failed: ${error.message}`,
  );

  throw error;
}

/**
 * Creates hooks that log every step transition and save execution progress after it without
 * waiting for the save. `flush` resolves once no save is running.
 */
function createProgressHooks(
  stateStore: LifecycleStore<OrchestrationState>,
  state: OrchestrationState,
  attempt: LifecycleAttempt,
  logger: LifecycleContext["logger"],
): { hooks: WorkflowHooks; flush: () => Promise<void> } {
  const prefix = `The ${attempt.operation} attempt ${attempt.id}`;
  let pending: WorkflowRunState | null = null;
  let saving: Promise<void> | null = null;

  // Transitions during a save share the next save, which writes the latest progress.
  const saveLatestProgress = async () => {
    while (pending) {
      const latest = pending;
      pending = null;

      try {
        // Parallel branches keep changing the progress while the save runs.
        const progressState = {
          ...latest,
          data: structuredClone(latest.data),
          step: structuredClone(latest.step),
        };

        // biome-ignore lint/performance/noAwaitInLoops: saves run one at a time so an older one can't overwrite a newer one
        await persistProgress(stateStore, state, attempt, progressState);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn(`${prefix} could not save its progress: ${reason}`);
      }
    }

    saving = null;
  };

  const persistExecutionProgress = (progressState: WorkflowRunState) => {
    pending = progressState;
    saving ??= saveLatestProgress();
  };

  const hooks: WorkflowHooks = {
    onStepFailure: (event, progressState) => {
      // Every ancestor of the failed step fails after it, so only the step that raised the error is logged.
      if (pathsEqual(event.path, event.error.path)) {
        logger.error(
          `${prefix} failed at step ${event.path.join("/")}: ${event.error.message ?? event.error.key}`,
        );
      }

      persistExecutionProgress(progressState);
    },
    onStepStart: (event, progressState) => {
      logger.debug(`${prefix} started step ${event.path.join("/")}.`);
      persistExecutionProgress(progressState);
    },
    onStepSuccess: (event, progressState) => {
      logger.debug(`${prefix} completed step ${event.path.join("/")}.`);
      persistExecutionProgress(progressState);
    },
  };

  const flush = async () => {
    await saving;
  };

  return { flush, hooks };
}

/** Applies an attempt's plan once. */
async function executePlan(
  options: ExecuteLifecycleAttemptOptions,
  attempt: LifecycleAttempt,
  baseline: AppStateSnapshot | null,
  hooks: WorkflowHooks,
): Promise<SucceededWorkflowState | FailedWorkflowState> {
  const result = await executePlannedWorkflow({
    attemptId: attempt.id,
    baseline,
    failureKey: "LIFECYCLE_APPLY_FAILED",
    hooks,
    initialState: toWorkflowState(attempt, attempt.plan.target?.config),
    lifecycleContext: options.lifecycleContext,
    plan: attempt.plan,
    rootStep: options.rootStep,
  });

  return result.state;
}

/** Recreates workflow execution state from a persisted lifecycle attempt. */
function toWorkflowState(
  attempt: LifecycleAttempt,
  config?: AppStateSnapshot["config"],
): InProgressWorkflowState {
  return {
    config,
    data: attempt.data,
    id: attempt.id,
    startedAt: attempt.startedAt,
    status: "in-progress",
    step: attempt.progress,
  };
}
