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

import { badRequest } from "@adobe/aio-commerce-lib-core/responses";
import * as v from "valibot";

import { CURRENT_STATE_KEY } from "#management/lifecycle/state";
import {
  createLifecycleAttemptStore,
  createOrchestrationStateStore,
} from "#management/lifecycle/storage";

import type { ActionResponse } from "@adobe/aio-commerce-lib-core/responses";
import type {
  LifecycleAttempt,
  LifecycleOperation,
  LifecyclePlan,
  LifecyclePlanDiff,
  OrchestrationState,
  SuccessfulResult,
} from "#management/common/orchestration";
import type { PlanningIssue } from "#management/common/workflow/resource";
import type { StepStatus } from "#management/common/workflow/types";

/** The number of attempts returned when `limit` is not given. */
export const DEFAULT_TIMELINE_LIMIT = 20;

/** The most attempts a single request can read. */
export const MAX_TIMELINE_LIMIT = 50;

/** The most config changes reported for one attempt. */
export const MAX_CONFIG_CHANGES = 200;

/** One operation a lifecycle plan proposed, without the before and after values. */
export type LifecycleOperationSummary = {
  id: string;
  label: string;
  kind: "add" | "update" | "remove";
  reason: "change" | "drift";
};

/** A lifecycle plan without the target config and the operation values. */
export type LifecyclePlanSummary = {
  id: string;
  operation: LifecycleOperation;
  actionVersion: string;
  fromVersion: string | null;
  toVersion: string | null;
  previousPlanId: string | null;
  issues: PlanningIssue[];
  domains: { path: string[]; operations: LifecycleOperationSummary[] }[];
};

/** One config value that differs between the target config of an attempt and the one before it. */
export type LifecycleConfigChange = {
  /** Dot path of the value, with array indexes in brackets. */
  path: string;
  kind: "add" | "update" | "remove";
  before?: unknown;
  after?: unknown;
};

/** The target config differences of an attempt against the previous attempt. */
export type LifecycleConfigDiff = {
  changes: LifecycleConfigChange[];

  /** More changes exist beyond {@link MAX_CONFIG_CHANGES}. */
  truncated: boolean;
};

/** A lifecycle attempt without its workflow data. */
export type LifecycleAttemptSummary = {
  id: string;
  previousAttemptId: string | null;
  operation: LifecycleOperation;
  status: LifecycleAttempt["status"];

  /** The attempt is still pending or in progress but its execution deadline passed. */
  expired: boolean;
  startedAt: string;
  completedAt: string | null;
  executionDeadline: string;
  plan: LifecyclePlanSummary;
  planDiff: LifecyclePlanDiff | null;

  /** Target config differences against the previous attempt, or `null` when either has no target config. */
  configDiff: LifecycleConfigDiff | null;
  progress: StepStatus;
  result: SuccessfulResult | null;
  failure: { key: string; message: string | null; path: string[] } | null;
};

/** The lifecycle attempts of the app, newest first. */
export type LifecycleTimeline = {
  baselineSnapshotId: string | null;
  pendingPlan: LifecyclePlanSummary | null;
  attempts: LifecycleAttemptSummary[];

  /** Older attempts exist beyond `limit`. */
  hasMore: boolean;

  /** An attempt in the chain could not be found, so older ones are missing. */
  isBroken: boolean;
};

type TimelineStores = {
  stateStore: { get: (key: string) => Promise<OrchestrationState | null> };
  attemptStore: { get: (key: string) => Promise<LifecycleAttempt | null> };
};

const LimitSchema = v.pipe(
  v.string(),
  v.transform(Number),
  v.integer(),
  v.minValue(1),
  v.maxValue(MAX_TIMELINE_LIMIT),
);

/** Parses the optional `limit` of the timeline request, or returns the bad request response. */
export function parseLifecycleTimelineQuery(
  query: Record<string, string | undefined>,
): { limit: number; error?: undefined } | { error: ActionResponse } {
  if (query.limit === undefined) {
    return { limit: DEFAULT_TIMELINE_LIMIT };
  }

  const parsed = v.safeParse(LimitSchema, query.limit);
  if (!parsed.success) {
    return {
      error: badRequest({
        body: {
          code: "invalid-lifecycle-query",
          message: `The limit must be an integer from 1 to ${MAX_TIMELINE_LIMIT}`,
        },
      }),
    };
  }

  return { limit: parsed.output };
}

function summarizePlan(plan: LifecyclePlan): LifecyclePlanSummary {
  return {
    actionVersion: plan.actionVersion,
    domains: plan.domains.map(({ path, operations }) => ({
      operations: operations.map(({ id, label, kind, reason }) => ({
        id,
        kind,
        label,
        reason,
      })),
      path,
    })),
    fromVersion: plan.source?.appVersion ?? null,
    id: plan.id,
    issues: plan.issues,
    operation: plan.operation,
    previousPlanId: plan.previousPlanId,
    toVersion: plan.target?.appVersion ?? null,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flattenConfig(
  value: unknown,
  path: string,
  out: Map<string, unknown>,
): void {
  if (isPlainObject(value) && Object.keys(value).length > 0) {
    for (const [key, child] of Object.entries(value)) {
      flattenConfig(child, path ? `${path}.${key}` : key, out);
    }
  } else if (Array.isArray(value) && value.length > 0) {
    value.forEach((child, index) => {
      flattenConfig(child, `${path}[${index}]`, out);
    });
  } else {
    out.set(path, value);
  }
}

/** Compares two configs leaf by leaf. */
export function diffConfigs(
  previous: unknown,
  current: unknown,
): LifecycleConfigDiff {
  const before = new Map<string, unknown>();
  const after = new Map<string, unknown>();
  flattenConfig(previous, "", before);
  flattenConfig(current, "", after);

  const changes: LifecycleConfigChange[] = [];
  for (const [path, value] of after) {
    if (!before.has(path)) {
      changes.push({ after: value, kind: "add", path });
    } else if (JSON.stringify(before.get(path)) !== JSON.stringify(value)) {
      changes.push({
        after: value,
        before: before.get(path),
        kind: "update",
        path,
      });
    }
  }
  for (const [path, value] of before) {
    if (!after.has(path)) {
      changes.push({ before: value, kind: "remove", path });
    }
  }

  changes.sort((a, b) => a.path.localeCompare(b.path));
  return {
    changes: changes.slice(0, MAX_CONFIG_CHANGES),
    truncated: changes.length > MAX_CONFIG_CHANGES,
  };
}

function isExpired(attempt: LifecycleAttempt, now: number): boolean {
  const isRunning =
    attempt.status === "pending" || attempt.status === "in-progress";
  return isRunning && Date.parse(attempt.executionDeadline) <= now;
}

function summarizeAttempt(
  attempt: LifecycleAttempt,
  previous: LifecycleAttempt | null,
  now: number,
): LifecycleAttemptSummary {
  const config = attempt.plan.target?.config;
  const previousConfig = previous?.plan.target?.config;
  return {
    configDiff:
      config && previousConfig ? diffConfigs(previousConfig, config) : null,
    completedAt: attempt.completedAt ?? null,
    executionDeadline: attempt.executionDeadline,
    expired: isExpired(attempt, now),
    failure:
      attempt.status === "failed"
        ? {
            key: attempt.failure.key,
            message: attempt.failure.message ?? null,
            path: attempt.failure.path,
          }
        : null,
    id: attempt.id,
    operation: attempt.operation,
    plan: summarizePlan(attempt.plan),
    planDiff: attempt.planDiff ?? null,
    previousAttemptId: attempt.previousAttemptId,
    progress: attempt.progress,
    result: attempt.status === "succeeded" ? attempt.result : null,
    startedAt: attempt.startedAt,
    status: attempt.status,
  };
}

/**
 * Reads the lifecycle attempts from the latest one back through `previousAttemptId`, up to `limit`.
 * It only reads: an expired attempt is reported as `expired` instead of being marked failed.
 */
export async function readLifecycleTimeline(
  { limit }: { limit: number },
  stores?: TimelineStores,
): Promise<LifecycleTimeline> {
  const { stateStore, attemptStore } = stores ?? (await createTimelineStores());
  const state = await stateStore.get(CURRENT_STATE_KEY);
  const now = Date.now();
  const found: LifecycleAttempt[] = [];
  let attempt = state?.latestAttempt ?? null;
  let isBroken = false;

  // One extra attempt is read so the oldest returned one can be compared with its predecessor.
  while (attempt && found.length <= limit) {
    found.push(attempt);
    const previousId = attempt.previousAttemptId;
    if (!previousId) {
      attempt = null;
      break;
    }

    // biome-ignore lint/performance/noAwaitInLoops: each attempt holds the id of the previous one
    attempt = await attemptStore.get(previousId);
    isBroken = attempt === null;
  }

  const attempts = found
    .slice(0, limit)
    .map((item, index) =>
      summarizeAttempt(item, found[index + 1] ?? null, now),
    );

  return {
    attempts,
    baselineSnapshotId: state?.baselineSnapshotId ?? null,
    hasMore: found.length > limit,
    isBroken: isBroken && found.length <= limit,
    pendingPlan: state?.pendingPlan ? summarizePlan(state.pendingPlan) : null,
  };
}

async function createTimelineStores(): Promise<TimelineStores> {
  const [stateStore, attemptStore] = await Promise.all([
    createOrchestrationStateStore(),
    createLifecycleAttemptStore(),
  ]);
  return { attemptStore, stateStore };
}
