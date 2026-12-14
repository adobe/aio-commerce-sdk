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

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { emphasize, formatList } from "@adobe/aio-cli-lib-commerce/output";
import { spawnDetached } from "@adobe/aio-cli-lib-commerce/process";
import { isRunFinished } from "@aio-commerce-sdk/cams-client";

import { CAMS_NAME } from "#lib/cams";
import { appFlags, associatedInstanceFlag } from "#lib/flags";
import { AppCommand } from "#lib/lifecycle/app-command";
import {
  describePlan,
  describePlanVersions,
  listPlanOperations,
} from "#lib/lifecycle/plan";
import {
  adoptRunInProgress,
  createPlanBlockedError,
  toRefusalError,
} from "#lib/lifecycle/refusals";
import {
  createRunFailedError,
  describeFailure,
  describeRun,
  describeRunEnd,
  getRunCalls,
  OPERATIONS,
  statusCommand,
} from "#lib/lifecycle/run";

import type { FollowOperation, FollowStep } from "@adobe/aio-cli-lib-commerce";
import type {
  ExtensionStatus,
  InProgressRefusal,
  LifecycleOperation,
  NotInstallableRefusal,
  PlanPreview,
  RunStatus,
  UpgradeConflictRefusal,
} from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";
import type { Association } from "#lib/cams";

/** A started detached watcher returned by `spawnDetached`. */
export type Watcher = {
  cancel: () => void;
  logPath: string;
  pid: number;
};

/**
 * The `outcome` of the `--json` result of the lifecycle commands, for each way the command ends: a
 * new run is `started`, a run in progress that the command joins and an app that is already where
 * the command would take it are `unchanged`.
 */
export const OUTCOMES = {
  "already-current": "unchanged",
  "already-installed": "unchanged",
  "already-unassociated": "unchanged",
  "in-progress": "unchanged",
  installed: "installed",
  started: "started",
  unassociated: "unassociated",
  "upgrade-conflict": "unchanged",
} as const;

/**
 * `--follow`, `--timeout`, `--instance`, `--workspace` and `--extension` of a command that starts
 * or shows a run.
 */
export const runFlags = {
  ...commerceFlags.follow,
  ...appFlags,
  instance: associatedInstanceFlag,
};

/** The punctuation that ends a sentence. */
const SENTENCE_END = /[.!?]$/u;

/** How long a follow waits between two syncs of a run. */
const SYNC_INTERVAL_MS = 2000;

/** How each status of a run's step shows in the progress of a follow. */
const STEP_STATUSES: Record<RunStatus["step"]["status"], FollowStep["status"]> =
  {
    failed: "failed",
    "in-progress": "running",
    pending: "pending",
    succeeded: "succeeded",
  };

/** The statuses of an extension whose app is installed. */
const INSTALLED_STATUSES = new Set<ExtensionStatus>([
  "INSTALLED",
  "UPGRADE_AVAILABLE",
  "UPGRADE_SUCCEEDED",
  "UPGRADING",
]);

/**
 * A step of a run and every step under it, as the progress of a follow draws them, indented by
 * their depth.
 */
function describeSteps(step: RunStatus["step"], depth = 0) {
  const steps: FollowStep[] = [
    {
      depth,
      label: step.meta.label || step.name,
      status: STEP_STATUSES[step.status],
    },
  ];

  for (const child of step.children) {
    steps.push(...describeSteps(child, depth + 1));
  }

  return steps;
}

/**
 * Removes the association once the app is uninstalled. An association that is already gone counts
 * as removed.
 *
 * @param association - The association to remove.
 *
 * @throws A {@link CommandError} If CAMS refuses, for example while a run is in progress.
 */
export async function removeAssociation(association: Association) {
  const deletion = await association.client.deleteExtension({
    extensionId: association.extensionId,
  });

  switch (deletion.kind) {
    case "unassociated": {
      return {
        appCleanup: deletion.unassociation.appCleanup,
        kind: deletion.kind,
      };
    }

    case "already-unassociated": {
      return { kind: deletion.kind };
    }

    default: {
      throw toRefusalError("uninstall", deletion, association.appArgs);
    }
  }
}

/** Base of the commands that start, read or follow lifecycle runs. */
export abstract class LifecycleCommand<
  T extends typeof Command,
> extends AppCommand<T> {
  // Also keeps oclif's help inheriting `baseFlags`, which stops at the first class without statics.
  public static override enableJsonFlag = true;

  /**
   * Starts the detached watcher that follows the run after the command ends, and for an
   * uninstallation then removes the association. It is not started for a run that ended, nor in CI.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to follow.
   *
   * @returns The started watcher, or `undefined` when no watcher started.
   */
  protected startWatcher(
    association: Association,
    operation: LifecycleOperation,
    run: RunStatus,
  ): Watcher | undefined {
    if (isRunFinished(run) || process.env.CI) {
      return;
    }

    const watcher = spawnDetached({
      args: [
        "commerce",
        "app",
        "watch",
        operation,
        run.id,
        "--workspace",
        association.workspaceId,
      ],
      diagnostics: this.diagnostics,
      logName: `aio-commerce-app-${operation}-${run.id}`,
    });

    if (!watcher) {
      return;
    }

    this.diagnostics.debug(`The watcher logs to ${watcher.logPath}`);
    return watcher;
  }

  /**
   * Follows the run until it ends, syncing it, which records its outcome in CAMS.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to follow.
   * @param options - `resume`, the command that continues following when the follow stops before
   * the end, `watcher`, the watcher that keeps following, `retry`, how ky retries each sync in
   * place of core's foreground budget, and `timeoutMs`, how long a command without `--timeout`
   * follows.
   *
   * @returns The run as it ended, or its latest state with `timedOut` when the timeout passed first.
   * @throws A {@link CommandError} If the run failed, or syncing it failed.
   */
  protected async followRun(
    association: Association,
    operation: LifecycleOperation,
    run: RunStatus,
    options: Pick<
      FollowOperation<RunStatus>,
      "resume" | "retry" | "timeoutMs"
    > & { watcher?: Watcher },
  ) {
    const { watcher, ...followOptions } = options;
    const isDone = (state: RunStatus) => {
      if (state.status === "failed") {
        watcher?.cancel();
        throw createRunFailedError(operation, state, association.appArgs);
      }

      return state.status === "succeeded";
    };

    if (isDone(run)) {
      return { state: run, timedOut: false };
    }

    const { syncRun } = getRunCalls(association, operation);
    return await this.follow({
      ...followOptions,
      activity: `waiting for the ${OPERATIONS[operation].noun} run ${run.id}`,
      // The outcome prints once after the steps end, so the progress never states it.
      describe: (state) => [
        `Steps of the ${OPERATIONS[operation].noun} run ${state.id}`,
        ...state.step.children.flatMap((child) => describeSteps(child)),
      ],
      id: run.id,
      initial: run,
      intervalMs: SYNC_INTERVAL_MS,
      isDone,
      read: async (readOptions) =>
        await syncRun(
          { extensionId: association.extensionId, runId: run.id },
          readOptions,
        ),
      watcherLog: watcher?.logPath,
    });
  }

  /**
   * Prints a run, and with `--follow` first follows it until it ends. When the timeout passes first,
   * the command exits with 4 after its result.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to print or follow.
   * @param options - `follow`, whether to follow it, and `watcher`, the watcher that keeps
   * following.
   *
   * @returns The run, as it ended when the command followed it, and with `--follow` whether the
   * timeout passed first.
   * @throws A {@link CommandError} If the run failed while the command followed it.
   */
  protected async settleRun(
    association: Association,
    operation: LifecycleOperation,
    run: RunStatus,
    options: { follow: boolean; watcher?: Watcher },
  ) {
    const resume = statusCommand(operation, run.id, association.appArgs);
    const { output } = this;

    if (options.follow) {
      const { state, timedOut } = await this.followRun(
        association,
        operation,
        run,
        { resume: [...resume, "--follow"], watcher: options.watcher },
      );

      if (!timedOut) {
        output.print(describeRunEnd(operation, state));
      }

      return { run: state, timedOut };
    }

    if (run.status === "failed") {
      const { next, rows } = describeFailure(run);
      output.print(describeRun(operation, run));
      output.rows(rows);

      for (const step of next) {
        output.next(step);
      }
    } else if (run.status === "succeeded") {
      output.print(describeRunEnd(operation, run));
    } else {
      output.print(describeRun(operation, run));
      output.next({
        command: [...resume, "--follow"],
        label: "To follow it, run",
      });
    }

    return { run };
  }

  /**
   * Prints the run that a start began, or the one in progress that it was refused for, and
   * returns it as the command's result. It starts the watcher in case the command stops before the
   * run ends, and with `--follow` it waits for the end first and cancels the watcher once the run
   * finishes.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation that started.
   * @param outcome - The start's outcome: the started run, or the refusal for a run in progress.
   * @param follow - Whether to follow the run.
   *
   * @throws A {@link CommandError} If the run failed, or no run of the operation is in progress.
   */
  protected async settleStart(
    association: Association,
    operation: LifecycleOperation,
    outcome:
      | { kind: "started"; run: RunStatus }
      | InProgressRefusal
      | UpgradeConflictRefusal,
    follow: boolean,
  ) {
    const { log } = this.output;
    const adopted = outcome.kind !== "started";
    const started = adopted
      ? await this.output.spinner(
          `Reading the ${OPERATIONS[operation].noun} in progress`,
          async () => await adoptRunInProgress(association, operation, outcome),
        )
      : outcome.run;

    if (started.status === "failed") {
      throw createRunFailedError(operation, started, association.appArgs);
    }

    if (adopted) {
      log.info(
        `An ${OPERATIONS[operation].noun} was already running, so the command takes it over instead of starting another.`,
      );
    }

    const watcher = this.startWatcher(association, operation, started);

    if (!(follow || isRunFinished(started))) {
      const watcherLog = watcher?.logPath;

      if (watcherLog) {
        log.info.tight(
          `A background process follows the run. Its log is ${watcherLog}.`,
        );
      } else {
        log.warn.tight(
          `Nothing follows the run in the background, so the ${CAMS_NAME} records how it ends only once a status command syncs it.`,
        );
      }

      this.printRunReceipt(started);
      this.output.next({
        command: [
          ...statusCommand(operation, started.id, association.appArgs),
          "--follow",
        ],
        label: "To follow it, run",
      });

      return { outcome: OUTCOMES[outcome.kind], run: started, watcherLog };
    }

    const settled = await this.settleRun(association, operation, started, {
      follow,
      watcher,
    });

    if (!settled.timedOut) {
      watcher?.cancel();
    }

    return {
      outcome: OUTCOMES[outcome.kind],
      ...settled,
      watcherLog: settled.timedOut ? watcher?.logPath : undefined,
    };
  }

  /**
   * Prints a run as the command's result: its id and status on a terminal, else the bare id.
   *
   * @param run - The run.
   */
  protected printRunReceipt(run: RunStatus) {
    this.output.receipt(run.id, [
      ["Run", run.id],
      ["Status", run.status],
    ]);
  }

  /**
   * Prints a plan for review, with the issues that don't block it: as a message before a start
   * confirms it, or as a receipt on stdout for a preview.
   *
   * @param operation - The operation of the plan.
   * @param preview - The preview with the plan.
   * @param style - How the plan prints.
   *
   * @returns The plan's id, which starts it.
   * @throws A {@link CommandError} `plan-blocked` If an issue blocks the plan.
   */
  protected reportPlan(
    operation: LifecycleOperation,
    { plan }: PlanPreview,
    style: "message" | "receipt" = "message",
  ) {
    if (plan.issues.some((issue) => issue.blocking)) {
      throw createPlanBlockedError(operation, plan.issues);
    }

    if (style === "receipt") {
      this.output.receipt(plan.id, describePlan(plan));
    } else {
      this.printPlan(operation, plan);
    }

    for (const issue of plan.issues) {
      this.output.log.warn.tight(issue.message);
    }

    return plan.id;
  }

  /**
   * Prints a plan as a message: its id, the versions it moves the app between, and its changes
   * and cleanup as lists.
   *
   * @param operation - The operation of the plan.
   * @param plan - The plan.
   */
  private printPlan(operation: LifecycleOperation, plan: PlanPreview["plan"]) {
    const versions = describePlanVersions(plan, emphasize);
    const { changes, cleanup } = listPlanOperations(plan);
    const lines = [
      `Plan ${emphasize(plan.id)} ${operation}s the app${versions ? `, version ${versions}` : ""}.`,
    ];

    if (changes.length > 0) {
      lines.push(`It runs these changes:\n${formatList(changes)}`);
    }

    if (cleanup.length > 0) {
      lines.push(
        `It cleans up what drifted from the app's config:\n${formatList(cleanup)}`,
      );
    }

    this.output.log.info(lines.join("\n"));
  }

  /**
   * Checks that the app is installed after a `not-installable` refusal, which CAMS also answers for
   * an app in a state that allows no installation, such as a failed upgrade.
   *
   * @param association - The association whose app CAMS refused to install.
   * @param refusal - The `not-installable` refusal.
   *
   * @returns The `already-installed` result, with the app's status.
   * @throws A {@link CommandError} If the app is not installed.
   */
  protected async requireInstalled(
    association: Association,
    refusal: NotInstallableRefusal,
  ) {
    const { currentStatus } = await this.output.spinner(
      "Checking the app's status",
      async () =>
        await association.client.getExtensionById({
          extensionId: association.extensionId,
        }),
    );

    if (!(currentStatus && INSTALLED_STATUSES.has(currentStatus))) {
      const message = refusal.message || "The app can't be installed.";
      // CAMS's message may lack the period before the sentence that follows it.
      const sentence = SENTENCE_END.test(message) ? message : `${message}.`;

      throw new CommandError({
        code: refusal.kind,
        hint: "Run `aio commerce app doctor` to see what the app needs.",
        message: `${sentence} Its status is ${currentStatus ?? "unknown"}.`,
      });
    }

    this.output.log.info(OPERATIONS.install.alreadyCurrent);
    return { kind: "already-installed" as const, status: currentStatus };
  }
}
