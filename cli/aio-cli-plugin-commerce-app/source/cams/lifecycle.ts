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

import {
  DEFAULT_MAX_CONSECUTIVE_FAILURES,
  isRunFinished,
} from "@aio-commerce-sdk/cams-client";
import {
  getTempLogPath,
  spawnDetached,
} from "@aio-commerce-sdk/scripting-utils/process";
import { Errors } from "@oclif/core";

import { CommandError, ExitCode } from "#base/error";
import { ASSOCIATE_HINT, NOT_ASSOCIATED } from "#cams/association";
import { createLineProgress, createLiveProgress } from "#cams/progress";
import { isLiveTerminal } from "#output/streams";
import { formatTree, runStatus, value } from "#output/style";
import { childEnv } from "#process";

import type {
  CamsInstanceApiClient,
  Extension,
  ExtensionDeletionOutcome,
  ExtensionStatus,
  InProgressRefusal,
  InstallationStartOutcome,
  LIFECYCLE_OPERATIONS,
  NotInstallableRefusal,
  RunStatus,
  UninstallationStartOutcome,
  UpgradeConflictRefusal,
  UpgradeStartOutcome,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";
import type { RunProgress } from "#cams/progress";
import type { Check } from "#diagnostics/checks";
import type { Output } from "#output/streams";

/** A lifecycle operation of an app, as CAMS names it. */
export type Operation = (typeof LIFECYCLE_OPERATIONS)[number];

/** Each operation's command, its noun, its status while it runs, and the CAMS calls for it. */
export const OPERATIONS = {
  install: {
    command: "aio commerce app install",
    followRun: "followInstallationRun",
    getRun: "getInstallationRun",
    noun: "installation",
    preview: "previewInstallation",
    runningStatus: "INSTALLING",
    start: "startInstallation",
  },
  uninstall: {
    command: "aio commerce app unassociate",
    followRun: "followUninstallationRun",
    getRun: "getUninstallationRun",
    noun: "uninstallation",
    preview: "previewUninstallation",
    runningStatus: "UNINSTALLING",
    start: "startUninstallation",
  },
  upgrade: {
    command: "aio commerce app upgrade",
    followRun: "followUpgradeRun",
    getRun: "getUpgradeRun",
    noun: "upgrade",
    preview: "previewUpgrade",
    runningStatus: "UPGRADING",
    start: "startUpgrade",
  },
} as const satisfies Record<
  Operation,
  Record<
    "followRun" | "getRun" | "preview" | "start",
    keyof CamsInstanceApiClient
  > & { command: string; noun: string; runningStatus: ExtensionStatus }
>;

/** What to do when the app needs to be installed. */
export const INSTALL_HINT = "Run `aio commerce app install`.";

/** What each status of an extension means: whether its app is installed, and how `doctor` reports it. */
export const EXTENSION_STATES: Record<
  ExtensionStatus,
  {
    check: Pick<Check, "message" | "remediation" | "status">;
    installed: boolean;
  }
> = {
  ASSOCIATED: {
    check: {
      message: "The app is not installed.",
      remediation: INSTALL_HINT,
      status: "warn",
    },
    installed: false,
  },
  INSTALLED: {
    check: { message: "The app is installed.", status: "pass" },
    installed: true,
  },
  INSTALLING: {
    check: {
      message: "An installation is in progress.",
      remediation: "Run `aio commerce app install status --follow`.",
      status: "warn",
    },
    installed: false,
  },
  PARTIALLY_INSTALLED: {
    check: {
      message: "The last installation or uninstallation failed.",
      remediation:
        "Run `aio commerce app install` or `aio commerce app unassociate` to try again.",
      status: "fail",
    },
    installed: false,
  },
  UNASSOCIATED: {
    check: {
      message: "The association was removed.",
      remediation: ASSOCIATE_HINT,
      status: "fail",
    },
    installed: false,
  },
  UNINSTALLED: {
    check: {
      message: "The app is not installed.",
      remediation: INSTALL_HINT,
      status: "warn",
    },
    installed: false,
  },
  UNINSTALLING: {
    check: {
      message: "An uninstallation is in progress.",
      remediation: "Run `aio commerce app unassociate status --follow`.",
      status: "warn",
    },
    installed: false,
  },
  UPGRADE_AVAILABLE: {
    check: {
      message: "The app is installed, and an upgrade is available.",
      remediation:
        "Run `aio commerce app upgrade preview`, then `aio commerce app upgrade`.",
      status: "warn",
    },
    installed: true,
  },
  UPGRADE_FAILED: {
    check: {
      message: "The last upgrade failed.",
      remediation: "Run `aio commerce app upgrade` to try again.",
      status: "fail",
    },
    installed: false,
  },
  UPGRADE_SUCCEEDED: {
    check: { message: "The app is installed.", status: "pass" },
    installed: true,
  },
  UPGRADING: {
    check: {
      message: "An upgrade is in progress.",
      remediation: "Run `aio commerce app upgrade status --follow`.",
      status: "warn",
    },
    installed: true,
  },
};

const TIMED_OUT = Symbol("timed-out");

const INTERRUPTED = Symbol("interrupted");

const SENTENCE_END = /[.!?]$/u;

/**
 * One sentence about the state of a run, such as "The installation run run-1 is in-progress.", or
 * "The run run-1 is in-progress." without an operation.
 */
export function describeRun(operation: Operation | undefined, run: RunStatus) {
  const verb = isRunFinished(run) ? "" : "is ";
  const noun = operation ? `${OPERATIONS[operation].noun} ` : "";

  return `The ${noun}run ${value(run.id)} ${verb}${runStatus(run.status)}.`;
}

/** The error of a run that ended `failed`: its error key as the code and its error message as the hint. */
export function runFailedError(operation: Operation, run: RunStatus) {
  return new CommandError({
    code: run.error ? { passthrough: run.error.key } : "run-failed",
    hint: run.error?.message ?? undefined,
    message: describeRun(operation, run),
  });
}

/** A refusal that CAMS or the app answers to a lifecycle call. */
type LifecycleRefusal = Extract<
  | ExtensionDeletionOutcome
  | InstallationStartOutcome
  | UninstallationStartOutcome
  | UpgradeStartOutcome,
  { message: string }
>;

/**
 * What each refusal of a lifecycle call tells the user, when CAMS gives no message or a command
 * reports the refusal as the app's state, and what to do next.
 */
export const REFUSALS = {
  "already-current": (operation: Operation) => ({
    message:
      operation === "install"
        ? "The app is already installed."
        : "The app is already up to date.",
  }),
  "in-progress": (operation: Operation, refusal?: InProgressRefusal) => ({
    hint: `Wait for it to end, then run \`${OPERATIONS[operation].command}\` again.`,
    message:
      refusal?.run && !isRunFinished(refusal.run)
        ? describeRun(refusal.run.operation, refusal.run)
        : "Another run is in progress.",
  }),
  "missing-required-configuration": () => ({}),
  "not-associated": () => NOT_ASSOCIATED,
  "not-installable": () => ({
    hint: "Run `aio commerce app doctor` to see what the app needs.",
    message: "The app can't be installed.",
  }),
  "not-installed": () => ({
    hint: INSTALL_HINT,
    message: "The app is not installed on the Commerce instance.",
  }),
  "nothing-to-uninstall": () => ({}),
  "plan-blocked": () => ({}),
  "stale-plan": (operation: Operation) => ({
    hint: `Run \`${OPERATIONS[operation].command} preview\` again and start the new plan.`,
  }),
  "uninstall-required": () => ({}),
  "upgrade-conflict": () => ({
    hint: "Follow it with `aio commerce app upgrade status --follow`.",
    message:
      "Another upgrade of this app is in progress or an automatic upgrade is pending.",
  }),
} satisfies Record<
  LifecycleRefusal["kind"],
  (operation: Operation) => { hint?: string; message?: string }
>;

/** The error of a CAMS refusal: its code passes through, with a hint about what to do next. */
export function refusalError(operation: Operation, refusal: LifecycleRefusal) {
  const text: { hint?: string; message?: string } =
    REFUSALS[refusal.kind](operation);

  let details: string | undefined;
  let message =
    refusal.message ||
    text.message ||
    `The ${OPERATIONS[operation].noun} was refused with ${refusal.kind}.`;

  switch (refusal.kind) {
    case "in-progress": {
      if (refusal.run) {
        ({ message } = REFUSALS[refusal.kind](operation, refusal));
      }
      break;
    }

    case "plan-blocked": {
      const blocking = refusal.issues
        .filter((issue) => issue.blocking)
        .map((issue) => issue.message);

      details = blocking.length > 0 ? formatTree(blocking) : undefined;
      break;
    }

    case "missing-required-configuration": {
      details =
        refusal.fields.length > 0
          ? `Set these configuration fields first: ${refusal.fields.join(", ")}.`
          : undefined;
      break;
    }

    default: {
      break;
    }
  }

  const hint = [details, text.hint].filter(Boolean).join("\n");

  return new CommandError({
    code: { passthrough: refusal.kind },
    hint: hint || undefined,
    message,
  });
}

/** Reads a run of the operation. */
async function getRun(
  association: Association,
  operation: Operation,
  runId: string,
) {
  return await association.client[OPERATIONS[operation].getRun]({
    extensionId: association.extensionId,
    runId,
  });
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

  const { runningStatus } = OPERATIONS[operation];

  return statusHistory(extension).findLast(
    (entry) => entry.status === runningStatus && entry.attemptId,
  )?.attemptId;
}

/**
 * Reads the newest run of the operation without changing anything.
 * @returns The run, or `null` when there is none.
 */
async function findLatestRun(association: Association, operation: Operation) {
  const { client, extensionId } = association;

  if (operation === "upgrade") {
    return await client.getLatestUpgradeRun({ extensionId });
  }

  const runId = await latestRunId(
    association,
    operation,
    await client.getExtensionById({ extensionId }),
  );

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
      hint: `Start one with \`${OPERATIONS[operation].command}\`.`,
      message: `The app has no ${OPERATIONS[operation].noun} run.`,
    });
  }

  return run;
}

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
  refusal: NotInstallableRefusal,
) {
  const { currentStatus } = await association.client.getExtensionById({
    extensionId: association.extensionId,
  });

  if (currentStatus && EXTENSION_STATES[currentStatus].installed) {
    return { kind: "already-installed" as const, status: currentStatus };
  }

  const text = REFUSALS[refusal.kind]();
  const message = refusal.message || text.message;
  const sentence = SENTENCE_END.test(message) ? message : `${message}.`;

  throw new CommandError({
    code: refusal.kind,
    hint: text.hint,
    message: `${sentence} Its status is ${currentStatus ?? "unknown"}.`,
  });
}

/**
 * Finds the run that a start refused as already in progress, so the command follows it instead.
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
    if (error instanceof CommandError && error.exitCode === ExitCode.NotFound) {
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

  /** The output that gets the warning when the user stops following the run. */
  output: Output;
  progress?: RunProgress;
  run: RunStatus;
  timeoutMs?: number;
}) {
  const {
    association,
    maxConsecutiveFailures = DEFAULT_MAX_CONSECUTIVE_FAILURES,
    operation,
    output,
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
    const runs = association.client[OPERATIONS[operation].followRun](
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

    throw error;
  } finally {
    clearTimeout(timer);

    process.removeListener("SIGINT", onInterrupt);
  }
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
  // Without FORCE_COLOR, so the log file gets no ANSI codes.
  const { FORCE_COLOR: _forceColor, ...env } = childEnv();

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
