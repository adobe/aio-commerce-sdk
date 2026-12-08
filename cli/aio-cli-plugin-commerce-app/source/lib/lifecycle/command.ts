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
import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import { spawnDetached } from "@adobe/aio-cli-lib-commerce/process";
import { isRunFinished } from "@aio-commerce-sdk/cams-client";
import { Flags } from "@oclif/core";

import { readWorkspace } from "#lib/aio/config";
import { assertSameInstance, isSameInstance } from "#lib/aio/instance";
import {
  ASSOCIATE_HINT,
  CAMS_NAME,
  NOT_ASSOCIATED_MESSAGE,
  readAssociation,
} from "#lib/cams";
import { BaseCommand } from "#lib/command";
import { associatedInstanceFlag } from "#lib/flags";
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
import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type {
  CommerceInstance,
  ExtensionStatus,
  InProgressRefusal,
  LifecycleOperation,
  NotInstallableRefusal,
  Plan,
  PlanPreview,
  RunStatus,
  UpgradeConflictRefusal,
} from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";
import type { Association } from "#lib/cams";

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

/** `--follow`, `--timeout` and `--instance` of a command that starts or shows a run. */
export const runFlags = {
  ...commerceFlags.follow,
  instance: associatedInstanceFlag,
};

/**
 * `--plan` of a command that starts a plan its `preview` printed.
 *
 * @param operation - The operation of the plan.
 */
export function createPlanFlag(operation: LifecycleOperation) {
  return Flags.string({
    description: `Start from this plan of ${OPERATIONS[operation].command} preview without asking. The app plans the run again from it as the run starts, so the run's plan has an id of its own.`,
    helpValue: "<id>",
  });
}

/**
 * The versions a plan moves the app between, such as `1.0.0 to 1.1.0`, as far as the plan knows
 * them, or an empty string when it knows neither.
 *
 * @param plan - The plan.
 */
export function describePlanVersions({ sourceVersion, targetVersion }: Plan) {
  return [sourceVersion, targetVersion]
    .filter((version) => version !== null)
    .join(" to ");
}

/**
 * The labels of the operations a plan runs: the changes the app config asks for, and the cleanup
 * of what drifted from it.
 *
 * @param plan - The plan.
 */
function listPlanOperations({ domains }: Plan) {
  const operations = domains.flatMap((domain) => domain.operations);
  const labelsOf = (reason: "change" | "drift") =>
    operations
      .filter((operation) => operation.reason === reason)
      .map(({ label }) => label);

  return { changes: labelsOf("change"), cleanup: labelsOf("drift") };
}

/**
 * The rows that show a plan for review: its id, the versions it moves the app between, and the
 * operations it runs, one per line.
 *
 * @param plan - The plan.
 */
export function describePlan(plan: Plan) {
  const versions = describePlanVersions(plan);
  const { changes, cleanup } = listPlanOperations(plan);
  const rows: Row[] = [["Plan", plan.id]];

  if (versions) {
    rows.push(["Version", versions]);
  }

  rows.push(["Changes", changes.length > 0 ? changes.join("\n") : "none"]);

  if (cleanup.length > 0) {
    rows.push(["Cleanup", cleanup.join("\n")]);
  }

  return rows;
}

/**
 * The start of a new plan as the step a command confirms. Without a terminal, its refusal names
 * first the command that starts a plan reviewed with the operation's `preview`.
 *
 * @param operation - The operation to start.
 * @param instance - The instance of the app.
 */
export function createStartStep(
  operation: LifecycleOperation,
  instance: CommerceInstance,
) {
  const { command } = OPERATIONS[operation];
  return {
    action: operation,
    next: [
      {
        command: [...command.split(" "), "--plan", "<PLAN_ID>"],
        label: `Review a plan with \`${command} preview\`, then start it`,
      },
    ],
    target: `the app on ${instance.baseUrl}`,
  };
}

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
      throw toRefusalError("uninstall", deletion);
    }
  }
}

/** Base of the commands that start, read or follow lifecycle runs. */
export abstract class LifecycleCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  // Also keeps oclif's help inheriting `baseFlags`, which stops at the first class without statics.
  public static override enableJsonFlag = true;

  /**
   * Reads the association the command acts on and prints its instance and where it came from. It
   * warns when `.aio` or the saved default selects another instance, when `.aio` selects one and
   * the workspace has no association, or when the saved instance can't be resolved without
   * `--instance`, and keeps the instance for the hint of a CAMS error about access to it.
   *
   * @param options - `instance` is what `--instance` names, `tokenTimeoutMs` how long reading the
   * access token may take, for a process that can't answer a login, `clearsAio` whether the
   * command clears `.aio` itself when the workspace has no association, so it doesn't warn, and
   * `printContext` whether to print the instance, `false` for a command that prints it itself.
   *
   * @returns The association with its target, and in `instanceName` the name the instance plugin
   * saved for the associated instance, if any, or `null` when the workspace is not associated.
   * @throws A {@link CommandError} If the association names no instance, or `--instance` names
   * another one or can't be resolved.
   */
  protected async findAssociation(
    options: {
      clearsAio?: boolean;
      instance?: string;
      printContext?: boolean;
      tokenTimeoutMs?: number;
    } = {},
  ) {
    const resolved =
      options.instance === undefined
        ? await this.resolveInstanceOrWarn()
        : await this.resolveInstance(options.instance);
    const association = await readAssociation(
      async () => await this.readToken({ timeoutMs: options.tokenTimeoutMs }),
      this.diagnostics,
    );

    if (!association) {
      if (resolved?.source === "local" && !options.clearsAio) {
        this.output.log.warn(
          `This workspace is not associated with a Commerce instance, but .aio records ${resolved.baseUrl}. Run \`aio commerce app sync\` to clear it from .aio.`,
        );
      }

      return null;
    }

    const { instance, orgId } = association;

    if (resolved?.source === "selector") {
      assertSameInstance(instance, resolved);
    }

    if (
      resolved?.source === "local" &&
      !isSameInstance(instance, resolved.baseUrl)
    ) {
      this.output.log.warn(
        `This workspace is associated with ${instance.baseUrl}, but .aio records ${resolved.baseUrl}. Run \`aio commerce app sync\` to record the associated instance in .aio.`,
      );
    } else if (
      resolved?.source === "global" &&
      !isSameInstance(instance, resolved.baseUrl)
    ) {
      this.output.log.warn(
        `This workspace is associated with ${instance.baseUrl}, but .aio records no instance and the saved default instance is ${resolved.baseUrl}. Run \`aio commerce app sync\` to record the associated instance in .aio.`,
      );
    } else if (
      resolved?.global &&
      resolved.global.baseUrl !== resolved.baseUrl
    ) {
      this.output.log.warn(
        `This workspace is associated with ${instance.baseUrl}, but the saved default instance is ${resolved.global.baseUrl}.`,
      );
    }

    const source = resolved?.source === "selector" ? "selector" : "association";
    const name =
      resolved && isSameInstance(instance, resolved.baseUrl)
        ? resolved.name
        : undefined;

    if (options.printContext ?? true) {
      this.printContext({ baseUrl: instance.baseUrl, name, source });
    }

    const { workspaceId, workspaceName } = readWorkspace();

    this.instance = instance;
    return {
      ...association,
      instanceName: name,
      target: {
        instance: { baseUrl: instance.baseUrl, type: instance.env },
        org: orgId,
        source,
        workspace: { id: workspaceId, name: workspaceName },
      },
    };
  }

  /**
   * Reads the association the command acts on, as {@link findAssociation} does, for a command that
   * needs one.
   *
   * @param instance - What `--instance` names, when given.
   *
   * @throws A {@link CommandError} If the workspace is not associated, the association names no
   * instance, or `--instance` names another one.
   */
  protected async requireAssociation(instance?: string) {
    const association = await this.findAssociation({ instance });

    if (!association) {
      throw new CommandError({
        code: "not-associated",
        hint: ASSOCIATE_HINT,
        message: NOT_ASSOCIATED_MESSAGE,
      });
    }

    return association;
  }

  /**
   * Starts the detached watcher that follows the run after the command ends, and for an
   * uninstallation then removes the association. It is not started for a run that ended, nor in CI.
   *
   * @param operation - The operation of the run.
   * @param run - The run to follow.
   *
   * @returns The path of the watcher's log, or `undefined` when no watcher started.
   */
  protected startWatcher(operation: LifecycleOperation, run: RunStatus) {
    if (isRunFinished(run) || process.env.CI) {
      return;
    }

    const watcher = spawnDetached({
      args: ["commerce", "app", "watch", operation, run.id],
      diagnostics: this.diagnostics,
      logName: `aio-commerce-app-${operation}-${run.id}`,
    });

    if (!watcher) {
      return;
    }

    this.diagnostics.debug(`The watcher logs to ${watcher.logPath}`);
    return watcher.logPath;
  }

  /**
   * Follows the run until it ends, syncing it, which records its outcome in CAMS.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to follow.
   * @param options - `resume`, the command that continues following when the follow stops before
   * the end, `watcherLog`, the log of the watcher that keeps following, `retry`, how ky retries
   * each sync in place of core's foreground budget, and `timeoutMs`, how long a command without
   * `--timeout` follows.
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
      "resume" | "retry" | "timeoutMs" | "watcherLog"
    >,
  ) {
    const isDone = (state: RunStatus) => {
      if (state.status === "failed") {
        throw createRunFailedError(operation, state);
      }

      return state.status === "succeeded";
    };

    if (isDone(run)) {
      return { state: run, timedOut: false };
    }

    const { syncRun } = getRunCalls(association, operation);
    return await this.follow({
      ...options,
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
    });
  }

  /**
   * Prints a run, and with `--follow` first follows it until it ends. When the timeout passes first,
   * the command exits with 4 after its result.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to print or follow.
   * @param options - `follow`, whether to follow it, and `watcherLog`, the log of the watcher that
   * keeps following.
   *
   * @returns The run, as it ended when the command followed it, and with `--follow` whether the
   * timeout passed first.
   * @throws A {@link CommandError} If the run failed while the command followed it.
   */
  protected async settleRun(
    association: Association,
    operation: LifecycleOperation,
    run: RunStatus,
    options: { follow: boolean; watcherLog?: string },
  ) {
    const resume = statusCommand(operation, run.id);
    const { output } = this;

    if (options.follow) {
      const { state, timedOut } = await this.followRun(
        association,
        operation,
        run,
        { resume: [...resume, "--follow"], watcherLog: options.watcherLog },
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
   * returns it as the command's result. It leaves the watcher behind to follow the run after the
   * command ends, and with `--follow` it waits for the end first.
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
      ? await adoptRunInProgress(association, operation, outcome)
      : outcome.run;

    if (started.status === "failed") {
      throw createRunFailedError(operation, started);
    }

    if (adopted) {
      log.info(
        `An ${OPERATIONS[operation].noun} was already running, so the command takes it over instead of starting another.`,
      );
    } else {
      this.reportPlanDiff(started);
    }

    const watcherLog = this.startWatcher(operation, started);

    if (!(follow || isRunFinished(started))) {
      if (watcherLog) {
        log.info.tight(
          `A background process follows the run. Its log is ${watcherLog}.`,
        );
      } else {
        log.warn.tight(
          `Nothing follows the run in the background, so the ${CAMS_NAME} records how it ends only once a status command syncs it.`,
        );
      }

      this.output.receipt(started.id, [
        ["Run", started.id],
        ["Status", started.status],
      ]);
      this.output.next({
        command: [...statusCommand(operation, started.id), "--follow"],
        label: "To follow it, run",
      });

      return { outcome: OUTCOMES[outcome.kind], run: started, watcherLog };
    }

    const settled = await this.settleRun(association, operation, started, {
      follow,
      watcherLog,
    });

    return { outcome: OUTCOMES[outcome.kind], ...settled, watcherLog };
  }

  /**
   * Warns when the plan of a run differs from the reviewed plan it was started from, which the app
   * planned again as the run started, naming the operations it added, changed and dropped.
   *
   * @param run - The run that started.
   */
  protected reportPlanDiff({ planDiff }: RunStatus) {
    if (!planDiff) {
      return;
    }

    const { added, changed, dropped, reviewedPlanId } = planDiff;
    const groups = [
      ["It adds", added],
      ["It changes", changed],
      ["It drops", dropped],
    ] as const;
    const lines = groups
      .filter(([, operations]) => operations.length > 0)
      .map(
        ([verb, operations]) =>
          `${verb}:\n${formatList(operations.map(({ label }) => label))}`,
      );

    if (lines.length > 0) {
      this.output.log.warn(
        [
          `The app planned the run again as it started, and its plan differs from the reviewed plan ${reviewedPlanId}.`,
          ...lines,
        ].join("\n"),
      );
    }
  }

  /**
   * Prints a plan for review, with the issues that don't block it.
   *
   * @param operation - The operation of the plan.
   * @param preview - The preview with the plan.
   *
   * @returns The plan's id, which starts it.
   * @throws A {@link CommandError} `plan-blocked` If an issue blocks the plan.
   */
  protected reportPlan(operation: LifecycleOperation, { plan }: PlanPreview) {
    if (plan.issues.some((issue) => issue.blocking)) {
      throw createPlanBlockedError(operation, plan.issues);
    }

    const versions = describePlanVersions(plan);
    const { changes, cleanup } = listPlanOperations(plan);
    const lines = [
      `Plan ${plan.id} ${operation}s the app${versions ? `, version ${versions}` : ""}.`,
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

    for (const issue of plan.issues) {
      this.output.log.warn.tight(issue.message);
    }

    return plan.id;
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
    const { currentStatus } = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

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
