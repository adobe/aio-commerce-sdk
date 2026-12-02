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
import {
  CamsClientError,
  DEFAULT_MAX_CONSECUTIVE_FAILURES,
  isRunFinished,
} from "@aio-commerce-sdk/cams-client";
import {
  getTempLogPath,
  spawnDetached,
} from "@aio-commerce-sdk/scripting-utils/process";
import { Errors } from "@oclif/core";
import { omit } from "es-toolkit";

import { toCommandError } from "#base/command";
import { CommandError, ExitCode } from "#base/error";
import { ASSOCIATE_HINT, NOT_ASSOCIATED_MESSAGE } from "#cams/association";
import { createLineProgress, createLiveProgress } from "#cams/progress";
import { isLiveTerminal } from "#output/streams";
import { formatTree, runStatus, value } from "#output/style";
import { childEnv } from "#process";

import type {
  CamsInstanceApiClient,
  Extension,
  InProgressRefusal,
  LIFECYCLE_OPERATIONS,
  PlanningIssue,
  RunStatus,
  UpgradeConflictRefusal,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";
import type { RunProgress } from "#cams/progress";
import type { Output } from "#output/streams";

/** A lifecycle operation of an app, as CAMS names it. */
export type Operation = (typeof LIFECYCLE_OPERATIONS)[number];

/** Each operation's command, its noun, and the extension's status while it runs. */
export const OPERATIONS = {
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

/**
 * The calls of the CAMS client that preview an operation and read and follow its runs.
 *
 * @param client - The CAMS client of the association.
 * @param operation - The operation to call.
 */
export function operationCalls(
  client: CamsInstanceApiClient,
  operation: Operation,
) {
  if (operation === "install") {
    return {
      followRun: client.followInstallationRun,
      getRun: client.getInstallationRun,
      preview: client.previewInstallation,
    };
  }

  if (operation === "uninstall") {
    return {
      followRun: client.followUninstallationRun,
      getRun: client.getUninstallationRun,
      preview: client.previewUninstallation,
    };
  }

  return {
    followRun: client.followUpgradeRun,
    getRun: client.getUpgradeRun,
    preview: client.previewUpgrade,
  };
}

/** What to do when the app needs to be installed. */
export const INSTALL_HINT = "Run `aio commerce app install`.";

export const ALREADY_INSTALLED = "The app is already installed.";

export const UP_TO_DATE = "The app is already up to date.";

export const NOT_INSTALLED =
  "The app is not installed on the Commerce instance.";

export const UPGRADE_CONFLICT =
  "Another upgrade of this app is in progress or an automatic upgrade is pending.";

/** What to do when the app can't be installed. */
export const DOCTOR_HINT =
  "Run `aio commerce app doctor` to see what the app needs.";

const TIMED_OUT = Symbol("timed-out");
const INTERRUPTED = Symbol("interrupted");

/**
 * One sentence about the state of a run, such as "The installation run run-1 is in-progress.", or
 * "The run run-1 is in-progress." without an operation.
 */
export function describeRun(operation: Operation | undefined, run: RunStatus) {
  const verb = isRunFinished(run) ? "" : "is ";
  const noun = operation ? `${OPERATIONS[operation].noun} ` : "";
  return `The ${noun}run ${value(run.id)} ${verb}${runStatus(run.status)}.`;
}

/**
 * How a run ended for people: {@link describeRun}, and the app's version when the run set one,
 * such as "The upgrade run run-1 succeeded. The app is now at version 2.0.0."
 */
export function describeRunEnd(operation: Operation, run: RunStatus) {
  const version = run.result?.appVersion;
  return version === undefined
    ? describeRun(operation, run)
    : `${describeRun(operation, run)} The app is now at version ${value(version)}.`;
}

/**
 * One sentence about the run that an `in-progress` refusal names, or about another run when it
 * names none that is still running.
 */
export function describeRunInProgress(refusal: InProgressRefusal) {
  const { run } = refusal;
  return run && !isRunFinished(run)
    ? describeRun(run.operation, run)
    : "Another run is in progress.";
}

/**
 * The error of a run that ended `failed`: its error key as the code, its error message as the hint,
 * and its execution activation in the message, with the error key too when the error has no
 * message.
 */
export function runFailedError(operation: Operation, run: RunStatus) {
  const { error } = run;
  const hint = error?.message ?? undefined;
  const reason =
    error && hint === undefined ? ` Its error is ${value(error.key)}.` : "";

  const execution = run.activations?.execution;
  const activation =
    execution === undefined
      ? ""
      : ` Its execution activation is ${value(execution)}.`;

  return new CommandError({
    code: error ? error.key : "run-failed",
    hint,
    message: `${describeRun(operation, run)}${reason}${activation}`,
  });
}

/** A refusal that CAMS or the app answers to a lifecycle call. */
type LifecycleRefusal =
  | { kind: "in-progress"; message: string; run: RunStatus | null }
  | {
      fields: string[];
      kind: "missing-required-configuration";
      message: string;
    }
  | { issues: PlanningIssue[]; kind: "plan-blocked"; message: string }
  | {
      kind:
        | "already-current"
        | "not-associated"
        | "not-installable"
        | "not-installed"
        | "nothing-to-uninstall"
        | "stale-plan"
        | "uninstall-required"
        | "upgrade-conflict";
      message: string;
    };

/**
 * The error of a CAMS refusal: its code passes through, with CAMS's message, else one of ours, and
 * a hint about what to do next.
 *
 * @param operation - The operation that CAMS refused.
 * @param refusal - The refusal.
 */
export function refusalError(operation: Operation, refusal: LifecycleRefusal) {
  const { command, noun } = OPERATIONS[operation];
  const refused = (message: string, hint?: string) =>
    new CommandError({
      code: refusal.kind,
      hint,
      message: refusal.message || message,
    });

  const fallback = `The ${noun} was refused with ${refusal.kind}.`;

  switch (refusal.kind) {
    case "already-current": {
      return refused(operation === "install" ? ALREADY_INSTALLED : UP_TO_DATE);
    }

    case "in-progress": {
      return new CommandError({
        code: refusal.kind,
        hint: `Wait for it to end, then run \`${command}\` again.`,
        message:
          refusal.message && !refusal.run
            ? refusal.message
            : describeRunInProgress(refusal),
      });
    }

    case "missing-required-configuration": {
      return refused(
        fallback,
        refusal.fields.length > 0
          ? `Set these configuration fields first: ${refusal.fields.join(", ")}.`
          : undefined,
      );
    }

    case "not-associated": {
      return refused(NOT_ASSOCIATED_MESSAGE, ASSOCIATE_HINT);
    }

    case "not-installable": {
      return refused("The app can't be installed.", DOCTOR_HINT);
    }

    case "not-installed": {
      return refused(NOT_INSTALLED, INSTALL_HINT);
    }

    case "plan-blocked": {
      const blocking = refusal.issues
        .filter((issue) => issue.blocking)
        .map((issue) => issue.message);

      return refused(
        fallback,
        blocking.length > 0 ? formatTree(blocking) : undefined,
      );
    }

    case "stale-plan": {
      return refused(
        fallback,
        `Run \`${command} preview\` again and start the new plan.`,
      );
    }

    case "upgrade-conflict": {
      return refused(
        UPGRADE_CONFLICT,
        "Follow it with `aio commerce app upgrade status --follow`.",
      );
    }

    default: {
      return refused(fallback);
    }
  }
}

/**
 * The id of the newest installation or uninstallation run in the extension's status history.
 *
 * @param extension - The extension, with its status history.
 * @param operation - The operation whose runs to look for.
 */
function historyRunId(
  extension: Extension,
  operation: "install" | "uninstall",
) {
  const { runningStatus } = OPERATIONS[operation];
  const newestFirst = extension.configuration.status.toSorted(
    (left, right) => right.seq - left.seq,
  );

  for (const { attemptId, status } of newestFirst) {
    if (status === runningStatus && attemptId !== null) {
      return attemptId;
    }
  }
}

/**
 * The id of the newest run of the operation: CAMS's latest upgrade run, or for installations and
 * uninstallations the newest run in the extension's status history.
 */
export async function latestRunId(
  association: Association,
  operation: Operation,
  extension: Extension,
) {
  if (operation === "upgrade") {
    const run = await association.client.getLatestUpgradeRun({
      extensionId: association.extensionId,
    });

    return run?.id;
  }

  return historyRunId(extension, operation);
}

/**
 * Reads the newest run of the operation without changing anything.
 *
 * @returns The run, or `null` when there is none.
 */
async function findLatestRun(association: Association, operation: Operation) {
  const { client, extensionId } = association;

  if (operation === "upgrade") {
    return await client.getLatestUpgradeRun({ extensionId });
  }

  const extension = await client.getExtensionById({ extensionId });
  const runId = historyRunId(extension, operation);
  return runId === undefined
    ? null
    : await operationCalls(client, operation).getRun({ extensionId, runId });
}

/**
 * Reads a run without changing anything: the given one, or the newest one of the operation.
 *
 * @throws A {@link CommandError} If no run id is given and the operation never ran.
 */
export async function readRun(
  association: Association,
  operation: Operation,
  runId: string | undefined,
) {
  const { client, extensionId } = association;
  const run = runId
    ? await operationCalls(client, operation).getRun({ extensionId, runId })
    : await findLatestRun(association, operation);

  if (!run) {
    throw new CommandError({
      code: "run-not-found",
      exitCode: ExitCode.NotFound,
      hint: `Start one with \`${OPERATIONS[operation].command}\`.`,
      message: `The app has no ${OPERATIONS[operation].noun} run.`,
    });
  }

  return run;
}

/**
 * Finds the run that a start refused as already in progress, so the command follows it instead.
 *
 * @throws A {@link CommandError} If no run of this operation is in progress.
 */
export async function adoptRunInProgress(
  association: Association,
  operation: Operation,
  refusal: InProgressRefusal | UpgradeConflictRefusal,
) {
  let run: RunStatus | null;

  try {
    run =
      (refusal.kind === "in-progress" ? refusal.run : null) ??
      (await findLatestRun(association, operation));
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

type FollowRunOptions = {
  association: Association;
  maxConsecutiveFailures?: number;
  operation: Operation;
  output: Output;
  progress?: RunProgress;
  run: RunStatus;
  timeoutMs?: number;
};

/** The loop of {@link followRun}: a failed run is returned, not thrown. */
async function syncUntilEnd(options: FollowRunOptions) {
  const {
    association,
    maxConsecutiveFailures = DEFAULT_MAX_CONSECUTIVE_FAILURES,
    operation,
    output,
    progress,
    timeoutMs,
  } = options;

  if (isRunFinished(options.run)) {
    return { run: options.run, timedOut: false };
  }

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
    const runs = operationCalls(association.client, operation).followRun(
      { extensionId: association.extensionId, runId: latest.id },
      {
        maxConsecutiveFailures,
        onRetry: (error) => {
          failures += 1;
          progress?.retry(error, failures, maxConsecutiveFailures);
        },
        signal: controller.signal,
      },
    );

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
      output.stderrLog.warn(
        `Stopped following the ${OPERATIONS[operation].noun} run ${value(latest.id)}. It keeps running.`,
      );

      Errors.exit(ExitCode.Interrupted);
    }

    const { command, noun } = OPERATIONS[operation];
    const failure = toCommandError(error, association.instance.env);
    const checkLater = `Check it later with \`${command} status ${latest.id}\`.`;

    // A retryable failure gets here only once polling gave up, while the run keeps going.
    if (error instanceof CamsClientError && error.retryable) {
      throw new CommandError(
        {
          code: failure.code,
          exitCode: failure.exitCode,
          hint: checkLater,
          message: `Stopped following the ${noun} run ${value(latest.id)}: CAMS did not answer ${maxConsecutiveFailures} times in a row.`,
        },
        { cause: error },
      );
    }

    throw new CommandError(
      {
        code: failure.code,
        exitCode: failure.exitCode,
        hint:
          failure.hint === undefined
            ? checkLater
            : `${failure.hint}\n${checkLater}`,
        message: failure.message,
      },
      { cause: error },
    );
  } finally {
    clearTimeout(timer);
    process.removeListener("SIGINT", onInterrupt);
  }
}

/**
 * Follows the run until it ends, the timeout passes or the user presses Ctrl-C, which exits with
 * 130 and prints the run id on stderr.
 *
 * @returns The run that succeeded, or the latest state with `timedOut` when the timeout passed
 * first.
 * @throws A {@link CommandError} If the run failed, or reading it failed.
 */
export async function followRun(options: FollowRunOptions) {
  const followed = await syncUntilEnd(options);

  if (followed.run.status === "failed") {
    throw runFailedError(options.operation, followed.run);
  }

  return followed;
}

/**
 * The progress of a followed run for people: redrawn in place on a terminal, line by line in CI or
 * when the output is not a terminal.
 */
export function createProgress(operation: Operation, output: Output) {
  const title = (run: RunStatus) => describeRun(operation, run);
  return isLiveTerminal(output)
    ? createLiveProgress(title, output.stdout)
    : createLineProgress(title, (line) => {
        output.log.message.tight(line);
      });
}

/**
 * Starts the detached watcher that follows the run after the command ends, and for an
 * uninstallation then removes the association. It is not started for a run that ended, nor in CI,
 * where nothing outlives the job.
 *
 * @returns The path of the watcher's log, or `undefined` when no watcher started.
 */
export function startWatcher(operation: Operation, run: RunStatus) {
  if (isRunFinished(run) || process.env.CI) {
    return;
  }

  const logPath = getTempLogPath(`aio-commerce-app-${operation}-${run.id}`);
  const watcher = spawnDetached({
    args: ["commerce", "app", "watch", operation, run.id],
    // Without FORCE_COLOR, so the log file gets no ANSI codes. With CI, aio's login refuses at once
    // instead of opening a browser from a background process.
    env: { ...omit(childEnv(), ["FORCE_COLOR"]), CI: "true" },
    logPath,
    script: process.argv[1] ?? "",
  });

  return watcher ? logPath : undefined;
}

/**
 * Removes the association once the app is uninstalled. An association that is already gone counts
 * as removed, because the command and its watcher may both get here.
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
      throw refusalError("uninstall", deletion);
    }
  }
}
