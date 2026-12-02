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

import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import {
  getTempLogPath,
  spawnDetached,
} from "@aio-commerce-sdk/scripting-utils/process";
import { Errors } from "@oclif/core";

import { BaseCommand } from "#base/command";
import { CommandError, ExitCode } from "#base/error";
import { ASSOCIATE_FIRST_HINT } from "#cams/association";
import { createLineProgress, createLiveProgress } from "#cams/progress";
import { log } from "#output/log";
import { isLiveTerminal } from "#output/prompts";
import { formatList, runStatus, value } from "#output/style";

import type {
  Extension,
  FollowRunOptions,
  PlanPreview,
  Refusal,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";
import type { Association } from "#cams/association";
import type { RunProgress } from "#cams/progress";

/** A lifecycle operation of an app, as CAMS names it. */
export type Operation = "install" | "uninstall" | "upgrade";

const OPERATIONS = {
  install: {
    command: "aio commerce app install",
    noun: "installation",
    runningStatus: "INSTALLING",
  },
  uninstall: {
    command: "aio commerce app unassociate",
    noun: "uninstallation",
    runningStatus: "UNINSTALLING",
  },
  upgrade: {
    command: "aio commerce app upgrade",
    noun: "upgrade",
    runningStatus: "UPGRADING",
  },
} as const;

const TIMED_OUT = Symbol("timed-out");

/** How many syncs in a row may fail before a command stops following a run. */
const MAX_CONSECUTIVE_FAILURES = 10;

const INTERRUPTED = Symbol("interrupted");

/** The command of the operation, such as `aio commerce app install`. */
function operationCommand(operation: Operation) {
  return OPERATIONS[operation].command;
}

/** Whether the run will not change anymore. */
export function isRunFinished(run: RunStatus) {
  return run.status === "succeeded" || run.status === "failed";
}

/** One sentence about the state of a run, such as "The installation run run-1 is in-progress." */
export function describeRun(operation: Operation, run: RunStatus) {
  const verb = isRunFinished(run) ? "" : "is ";

  return `The ${OPERATIONS[operation].noun} run ${value(run.id)} ${verb}${runStatus(run.status)}.`;
}

/** The error of a run that ended `failed`: its error key as the code and its error message as the hint. */
export function runFailedError(operation: Operation, run: RunStatus) {
  return new CommandError({
    code: run.error ? { passthrough: run.error.key } : "run-failed",
    hint: run.error?.message ?? undefined,
    message: describeRun(operation, run),
  });
}

/** The hint of a refusal that installing the app fixes. */
const INSTALL_FIRST_HINT = "Run `aio commerce app install` first.";

/** The remediation of a check that installing the app fixes. */
export const INSTALL_REMEDIATION = "Run `aio commerce app install`.";

const REFUSAL_HINTS = new Map<string, (operation: Operation) => string>([
  [
    "in-progress",
    (operation) =>
      `Another run is in progress. Wait for it to end, then run \`${operationCommand(operation)}\` again.`,
  ],
  ["not-associated", () => ASSOCIATE_FIRST_HINT],
  ["not-installed", () => INSTALL_FIRST_HINT],
  [
    "stale-plan",
    (operation) =>
      `Run \`${operationCommand(operation)} preview\` again and start the new plan.`,
  ],
  [
    "upgrade-conflict",
    () =>
      "Another upgrade is running. Follow it with `aio commerce app upgrade status --follow`.",
  ],
]);

/** The error of a CAMS refusal: its code passes through, with a hint about what to do next. */
export function refusalError(operation: Operation, refusal: Refusal<string>) {
  // SAFETY: cams-client parsed the issues of a plan-blocked refusal with its PlanningIssueSchema.
  const blocking =
    "issues" in refusal && Array.isArray(refusal.issues)
      ? (refusal.issues as { blocking: boolean; message: string }[])
          .filter((issue) => issue.blocking)
          .map((issue) => issue.message)
      : [];

  const details = blocking.length > 0 ? [formatList(blocking)] : [];

  const fields =
    "fields" in refusal &&
    Array.isArray(refusal.fields) &&
    refusal.fields.length > 0
      ? [`Set these configuration fields first: ${refusal.fields.join(", ")}.`]
      : [];

  const hint = [
    ...details,
    ...fields,
    REFUSAL_HINTS.get(refusal.kind)?.(operation),
  ].filter(Boolean);

  return new CommandError({
    code: { passthrough: refusal.kind },
    hint: hint.length > 0 ? hint.join("\n") : undefined,
    message:
      refusal.message ||
      `The ${OPERATIONS[operation].noun} was refused with ${refusal.kind}.`,
  });
}

async function getRun(
  association: Association,
  operation: Operation,
  runId: string,
) {
  const params = { extensionId: association.extensionId, runId };
  const { client } = association;

  if (operation === "install") {
    return await client.getInstallationRun(params);
  }

  return operation === "upgrade"
    ? await client.getUpgradeRun(params)
    : await client.getUninstallationRun(params);
}

function syncUntilFinished(
  association: Association,
  operation: Operation,
  runId: string,
  options: FollowRunOptions,
) {
  const params = { extensionId: association.extensionId, runId };
  const { client } = association;

  if (operation === "install") {
    return client.followInstallationRun(params, options);
  }

  return operation === "upgrade"
    ? client.followUpgradeRun(params, options)
    : client.followUninstallationRun(params, options);
}

/** The extension's status history, oldest entry first. */
function statusHistory(extension: Extension) {
  return extension.configuration.status.toSorted(
    (left, right) => left.seq - right.seq,
  );
}

/** The newest entry of the extension's status history. */
export function newestStatusEntry(extension: Extension) {
  return statusHistory(extension).at(-1);
}

/** The id of the newest run of the operation in the extension's status history. */
export function newestRunIdInHistory(
  extension: Extension,
  operation: Operation,
) {
  const { runningStatus } = OPERATIONS[operation];

  return statusHistory(extension).findLast(
    (entry) => entry.status === runningStatus && entry.attemptId,
  )?.attemptId;
}

/**
 * Reads the newest run of the operation without changing anything: CAMS's latest upgrade run, or
 * for installations and uninstallations the newest run in the extension's status history.
 * @returns The run, or `null` when there is none.
 */
async function findLatestRun(association: Association, operation: Operation) {
  const { client, extensionId } = association;

  if (operation === "upgrade") {
    return await client.getLatestUpgradeRun({ extensionId });
  }

  const extension = await client.getExtensionById({ extensionId });

  const runId = newestRunIdInHistory(extension, operation);

  return runId ? await getRun(association, operation, runId) : null;
}

/**
 * Reads a run without changing anything: the given one, or the newest one of the operation.
 * @throws A {@link CommandError} If no run id is given and the operation never ran.
 */
export async function readRun(
  association: Association,
  operation: Operation,
  runId: string | undefined,
) {
  const run = runId
    ? await getRun(association, operation, runId)
    : await findLatestRun(association, operation);

  if (!run) {
    throw new CommandError({
      code: "run-not-found",
      exitCode: ExitCode.NotFound,
      hint: `Start one with \`${operationCommand(operation)}\`.`,
      message: `The app has no ${OPERATIONS[operation].noun} run.`,
    });
  }

  return run;
}

const SENTENCE_END = /[.!?]$/u;

/** The text with a period at its end, unless it already ends a sentence. */
function asSentence(text: string) {
  return SENTENCE_END.test(text) ? text : `${text}.`;
}

/** The statuses of an extension whose app is installed and in a working state. */
const INSTALLED_STATUSES = new Set<string>([
  "INSTALLED",
  "UPGRADE_AVAILABLE",
  "UPGRADE_SUCCEEDED",
  "UPGRADING",
]);

/**
 * Reads the extension after CAMS refused an installation with `not-installable`, which it answers
 * both for an installed app and for an app in a state that allows no installation, such as a failed
 * upgrade or a removed association.
 *
 * @returns `already-installed` when the app is installed.
 * @throws A {@link CommandError} When it is not.
 */
export async function confirmInstalled(
  association: Association,
  refusal: Refusal<"not-installable">,
) {
  const { currentStatus } = await association.client.getExtensionById({
    extensionId: association.extensionId,
  });

  if (currentStatus && INSTALLED_STATUSES.has(currentStatus)) {
    return { kind: "already-installed" as const, status: currentStatus };
  }

  throw new CommandError({
    code: refusal.kind,
    hint: "Run `aio commerce app doctor` to see what the app needs.",
    message: `${asSentence(refusal.message || "The app can't be installed")} Its status is ${currentStatus ?? "unknown"}.`,
  });
}

/**
 * Finds the run that a start refused as already in progress, so the command follows it instead.
 * @throws A {@link CommandError} If no run of this operation is in progress.
 */
export async function adoptRunInProgress(
  association: Association,
  operation: Operation,
  refusal: Refusal<"in-progress" | "upgrade-conflict">,
) {
  const named = "run" in refusal ? refusal.run : null;
  let run: RunStatus | null;

  try {
    run = named ?? (await findLatestRun(association, operation));
  } catch (error) {
    // An older app no longer reports a run that the status history names.
    if (error instanceof CamsClientError && error.status === HTTP_NOT_FOUND) {
      throw refusalError(operation, refusal);
    }

    throw error;
  }

  const isOwnRun = !run?.operation || run.operation === operation;

  if (!run || isRunFinished(run) || !isOwnRun) {
    throw refusalError(operation, refusal);
  }

  return run;
}

/**
 * Syncs the run until it ends, the timeout passes or the user presses Ctrl-C, which exits with 130
 * and prints the run id on stderr.
 */
export async function followRun(options: {
  association: Association;
  maxConsecutiveFailures?: number;
  operation: Operation;
  progress?: RunProgress;
  run: RunStatus;
  timeoutMs?: number;
}) {
  const {
    association,
    maxConsecutiveFailures = MAX_CONSECUTIVE_FAILURES,
    operation,
    progress,
    timeoutMs,
  } = options;

  let latest = options.run;
  let failures = 0;

  const controller = new AbortController();

  const timer =
    timeoutMs === undefined
      ? undefined
      : setTimeout(() => {
          controller.abort(TIMED_OUT);
        }, timeoutMs);

  const onInterrupt = () => {
    controller.abort(INTERRUPTED);
  };

  process.once("SIGINT", onInterrupt);

  progress?.update(latest);

  try {
    const runs = syncUntilFinished(association, operation, latest.id, {
      maxConsecutiveFailures,
      onRetry: (error) => {
        failures += 1;

        progress?.retry(error, failures, maxConsecutiveFailures);
      },
      signal: controller.signal,
    });

    for await (const run of runs) {
      failures = 0;

      latest = run;

      progress?.update(run);
    }

    return { run: latest, timedOut: false };
  } catch (error) {
    if (controller.signal.reason === TIMED_OUT) {
      return { run: latest, timedOut: true };
    }

    if (controller.signal.reason === INTERRUPTED) {
      log.warn(
        `Stopped following the ${OPERATIONS[operation].noun} run ${value(latest.id)}. It keeps running.`,
        { output: process.stderr },
      );

      Errors.exit(ExitCode.Interrupted);
    }

    throw error;
  } finally {
    clearTimeout(timer);

    process.removeListener("SIGINT", onInterrupt);
  }
}

/** Prints the title of a run in the progress of a command. */
function runTitle(operation: Operation) {
  return (run: RunStatus) => describeRun(operation, run);
}

/**
 * The progress of a followed run for people: redrawn in place on a terminal, line by line in CI or
 * when the output is not a terminal.
 */
export function createProgress(operation: Operation) {
  return isLiveTerminal()
    ? createLiveProgress(runTitle(operation))
    : createLineProgress(runTitle(operation), (line) => {
        log.message(line, { spacing: 0 });
      });
}

/**
 * Starts the detached watcher that follows the run after the command ends, and for an
 * uninstallation then removes the association. It is not started in CI, where nothing outlives the
 * job.
 *
 * @returns The path of the watcher's log, or `undefined` when no watcher started.
 */
export function startWatcher(operation: Operation, runId: string) {
  if (process.env.CI) {
    return;
  }

  const logPath = getTempLogPath(`aio-commerce-app-${operation}-${runId}`);
  // Without DEBUG and AIO_LOG_LEVEL, because aio's libraries then log tokens, and without
  // FORCE_COLOR, so the log file gets no ANSI codes.
  const {
    AIO_LOG_LEVEL: _logLevel,
    DEBUG: _debug,
    FORCE_COLOR: _forceColor,
    ...env
  } = process.env;

  const watcher = spawnDetached({
    args: ["commerce", "app", "watch", operation, runId],
    // aio's login then refuses at once instead of opening a browser from a background process.
    env: { ...env, CI: "true" },
    logPath,
    script: process.argv[1] ?? "",
  });

  return watcher ? logPath : undefined;
}

/**
 * Removes the association once the app is uninstalled. An association that is already gone counts
 * as removed, because the command and its watcher may both get here.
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
      throw refusalError("uninstall", deletion);
    }
  }
}

/** Base of the commands that start or read lifecycle runs. */
export abstract class LifecycleCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  /**
   * Prints a run and returns it as the command's result. With `follow`, it first follows the run
   * until it ends, and exits with 4 when the timeout passes.
   *
   * @param kind - How the command got the run, such as `started`, used as the result's `kind`
   * unless the command followed the run to its end.
   * @throws A {@link CommandError} If the run failed.
   */
  protected async settleRun(options: {
    association: Association;
    follow: boolean;
    kind: string;
    operation: Operation;
    run: RunStatus;
    timeoutMs: number;
  }) {
    const { association, follow, operation, timeoutMs } = options;
    let { kind, run } = options;

    const afterProgressLines =
      follow && !isRunFinished(run) && !this.jsonEnabled() && !isLiveTerminal();

    if (follow && !isRunFinished(run)) {
      const followed = await followRun({
        association,
        operation,
        progress: this.jsonEnabled() ? undefined : createProgress(operation),
        run,
        timeoutMs,
      });

      ({ run } = followed);

      kind = run.status;

      if (followed.timedOut) {
        this.exitNotReady(
          { kind, run },
          `${describeRun(operation, run)} The timeout passed before it ended.`,
          `Run \`${operationCommand(operation)} status ${run.id} --follow\` to keep following it.`,
        );
      }
    }

    if (run.status === "failed") {
      throw runFailedError(operation, run);
    }

    if (run.status === "succeeded") {
      this.report(
        describeRun(operation, run),
        "success",
        afterProgressLines ? { spacing: 0 } : undefined,
      );
    } else {
      this.report(
        `${describeRun(operation, run)}\nFollow it with \`${operationCommand(operation)} status ${run.id} --follow\`.`,
      );
    }

    return { kind, run };
  }

  /**
   * Prints a run that a start began or adopted, and returns it as the command's result. It leaves
   * the watcher behind to follow the run after the command ends, and with `follow` it waits for
   * the end first.
   *
   * @param afterPlan - Whether the command just printed the plan, which the line about the
   * watcher continues.
   * @throws A {@link CommandError} If the run failed.
   */
  protected async settleStartedRun(options: {
    afterPlan: boolean;
    association: Association;
    follow: boolean;
    kind: string;
    operation: Operation;
    run: RunStatus;
    timeoutMs: number;
  }) {
    const { follow, operation, run } = options;

    const watcherLog = isRunFinished(run)
      ? undefined
      : startWatcher(operation, run.id);

    if (watcherLog) {
      this.logger.debug(`The watcher logs to ${watcherLog}`);
    }

    if (!(follow || isRunFinished(run))) {
      this.report(
        watcherLog
          ? `A background process follows the run. Its log is ${watcherLog}.`
          : "Nothing follows the run in the background. Add --follow to wait for it.",
        "info",
        { spacing: options.afterPlan ? 0 : undefined },
      );
    }

    const result = await this.settleRun(options);

    return watcherLog ? { ...result, watcherLog } : result;
  }

  /** Prints a plan for review, unless `--json` is on. */
  protected reportPlan(preview: PlanPreview) {
    if (this.jsonEnabled()) {
      return;
    }

    const { plan } = preview;
    const versions = [plan.sourceVersion, plan.targetVersion]
      .filter(Boolean)
      .map((version) => value(String(version)));

    log.info(
      `Plan ${value(plan.id)}: ${[plan.operation, ...versions].join(", ")}.`,
    );

    for (const issue of plan.issues) {
      const line = `${issue.blocking ? "Blocking: " : ""}${issue.message}`;

      if (issue.blocking) {
        log.error(line, { spacing: 0 });
      } else {
        log.warn(line, { spacing: 0 });
      }
    }
  }
}
