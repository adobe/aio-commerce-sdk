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

import { styleText } from "node:util";

import {
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";
import { value } from "@aio-cli-plugin-commerce/common/output/style";
import {
  CamsClientError,
  DEFAULT_MAX_CONSECUTIVE_FAILURES,
  isRunFinished,
} from "@aio-commerce-sdk/cams-client";
import { unicodeOr } from "@clack/prompts";

import { toCommandError } from "#lib/command";

import type {
  Extension,
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";
import type { RunProgress } from "#lib/lifecycle/progress";

/** The color and the symbol of each status of a run or step. */
const RUN_STATUS_STYLES: Record<
  RunStatus["status"],
  { style: Parameters<typeof styleText>[0]; symbol: string }
> = {
  failed: { style: "redBright", symbol: unicodeOr("✖", "x") },
  "in-progress": { style: "yellow", symbol: unicodeOr("◐", "~") },
  pending: { style: "yellow", symbol: unicodeOr("○", "-") },
  succeeded: { style: "greenBright", symbol: unicodeOr("✔", "+") },
};

/**
 * Styles the status of a run or step: yellow while it runs, green when it succeeded and red when it
 * failed.
 *
 * @param status - The status, which picks the color.
 * @param text - The text to style, the status by default.
 */
export function runStatus(status: RunStatus["status"], text: string = status) {
  return styleText(RUN_STATUS_STYLES[status].style, text);
}

/**
 * The symbol of a run or step's status, in the status's color.
 *
 * @param status - The status, which picks the symbol and its color.
 */
export function runStatusSymbol(status: RunStatus["status"]) {
  return runStatus(status, RUN_STATUS_STYLES[status].symbol);
}

/**
 * The command, noun and running status of each operation, and its message for `already-current`.
 */
export const OPERATIONS = {
  install: {
    alreadyCurrent: "The app is already installed.",
    command: "aio commerce app install",
    noun: "installation",
    runningStatus: "INSTALLING",
  },
  uninstall: {
    alreadyCurrent: undefined,
    command: "aio commerce app unassociate",
    noun: "uninstallation",
    runningStatus: "UNINSTALLING",
  },
  upgrade: {
    alreadyCurrent: "The app is already up to date.",
    command: "aio commerce app upgrade",
    noun: "upgrade",
    runningStatus: "UPGRADING",
  },
} as const;

/**
 * Picks the calls of the association's CAMS client that read and follow the runs of an operation.
 *
 * @param association - The association whose client to use.
 * @param operation - The operation of the runs.
 */
function getRunCalls(association: Association, operation: LifecycleOperation) {
  const { client } = association;

  switch (operation) {
    case "install": {
      return {
        followRun: client.followInstallationRun,
        getRun: client.getInstallationRun,
      };
    }

    case "uninstall": {
      return {
        followRun: client.followUninstallationRun,
        getRun: client.getUninstallationRun,
      };
    }

    default: {
      return {
        followRun: client.followUpgradeRun,
        getRun: client.getUpgradeRun,
      };
    }
  }
}

/** The abort reason of a follow that reached its timeout. */
const TIMED_OUT = Symbol("timed-out");
/** The abort reason of a follow that the user interrupted with Ctrl-C. */
const INTERRUPTED = Symbol("interrupted");

/**
 * Describes the state of a run in one sentence, such as "The installation run run-1 is
 * in-progress.", or "The run run-1 is in-progress." without an operation.
 *
 * @param operation - The operation of the run, when known.
 * @param run - Any run, running or finished.
 */
export function describeRun(
  operation: LifecycleOperation | undefined,
  run: RunStatus,
) {
  const verb = isRunFinished(run) ? "" : "is ";
  const noun = operation ? `${OPERATIONS[operation].noun} ` : "";
  return `The ${noun}run ${value(run.id)} ${verb}${runStatus(run.status)}.`;
}

/**
 * Describes how a run ended for people: {@link describeRun}, and the app's version when the run set
 * one, such as "The upgrade run run-1 succeeded. The app is now at version 2.0.0."
 *
 * @param operation - The operation of the run.
 * @param run - The run that ended.
 */
export function describeRunEnd(operation: LifecycleOperation, run: RunStatus) {
  const version = run.result?.appVersion;
  return version === undefined
    ? describeRun(operation, run)
    : `${describeRun(operation, run)} The app is now at version ${value(version)}.`;
}

/**
 * Creates the error of a failed run. Its code is the run's error key, its hint the error message,
 * and its message names the execution activation.
 *
 * @param operation - The operation of the run.
 * @param run - The failed run, with its error and activations when CAMS sent them.
 */
export function createRunFailedError(
  operation: LifecycleOperation,
  run: RunStatus,
) {
  const { error } = run;
  let hint: string | undefined;
  let reason = "";

  if (error?.message !== undefined && error.message !== null) {
    hint = error.message;
  } else if (error) {
    reason = ` Its error is ${value(error.key)}.`;
  }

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

/**
 * Finds the id of the newest installation or uninstallation run in the extension's status history.
 *
 * @param extension - The extension, with its status history.
 * @param operation - The operation whose runs to look for.
 *
 * @returns The run id, or `undefined` when the history has none.
 */
export function findHistoryRunId(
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
 * Reads the newest run of the operation without changing anything: CAMS's latest upgrade run, or
 * for installations and uninstallations the newest run in the extension's status history.
 *
 * @param association - The association whose app runs the operation.
 * @param operation - The operation of the run.
 *
 * @returns The run, or `null` when there is none.
 */
export async function findLatestRun(
  association: Association,
  operation: LifecycleOperation,
) {
  const { client, extensionId } = association;

  if (operation === "upgrade") {
    return await client.getLatestUpgradeRun({ extensionId });
  }

  const extension = await client.getExtensionById({ extensionId });
  const runId = findHistoryRunId(extension, operation);
  return runId === undefined
    ? null
    : await getRunCalls(association, operation).getRun({ extensionId, runId });
}

/**
 * Reads a run without changing anything: the given one, or the newest one of the operation.
 *
 * @param association - The association whose app runs the operation.
 * @param operation - The operation of the run.
 * @param runId - The run to read, or `undefined` for the newest one.
 *
 * @throws A {@link CommandError} If no run id is given and the operation never ran.
 */
export async function readRun(
  association: Association,
  operation: LifecycleOperation,
  runId: string | undefined,
) {
  const { extensionId } = association;
  const run = runId
    ? await getRunCalls(association, operation).getRun({ extensionId, runId })
    : await findLatestRun(association, operation);

  if (!run) {
    throw new CommandError({
      code: "run-not-found",
      exitCode: EXIT_CODES.NOT_FOUND,
      hint: `Start one with \`${OPERATIONS[operation].command}\`.`,
      message: `The app has no ${OPERATIONS[operation].noun} run.`,
    });
  }

  return run;
}

/** The options of {@link followRun}. */
type FollowRunOptions = {
  association: Association;
  /** How many polls in a row may fail before following stops. */
  maxConsecutiveFailures?: number;
  operation: LifecycleOperation;
  /** Prints the run after each poll, and each poll that is tried again. */
  progress?: RunProgress;
  /** The run to follow. */
  run: RunStatus;
  /** How long to follow the run, without a limit when unset. */
  timeoutMs?: number;
};

/**
 * Follows the run until it ends, the timeout passes or the user presses Ctrl-C.
 *
 * @param options - What to follow and how.
 *
 * @returns The run that succeeded, or the latest state with `timedOut` when the timeout passed
 * first.
 * @throws A {@link CommandError} If the run failed, reading it failed, or the user pressed Ctrl-C,
 * which exits with 130 and names the run.
 */
export async function followRun(options: FollowRunOptions) {
  const {
    association,
    maxConsecutiveFailures = DEFAULT_MAX_CONSECUTIVE_FAILURES,
    operation,
    progress,
    timeoutMs,
  } = options;

  if (isRunFinished(options.run)) {
    if (options.run.status === "failed") {
      throw createRunFailedError(operation, options.run);
    }

    return { run: options.run, timedOut: false };
  }

  const { command, noun } = OPERATIONS[operation];
  let latest = options.run;
  let timedOut = false;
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
    const runs = getRunCalls(association, operation).followRun(
      { extensionId: association.extensionId, runId: latest.id },
      {
        maxConsecutiveFailures,
        onRetry: (error, failures) => {
          progress?.retry(error, failures, maxConsecutiveFailures);
        },
        signal: controller.signal,
      },
    );

    for await (const run of runs) {
      latest = run;
      progress?.update(run);
    }
  } catch (error) {
    if (controller.signal.reason === TIMED_OUT) {
      timedOut = true;
    } else if (controller.signal.reason === INTERRUPTED) {
      throw new CommandError(
        {
          code: "cancelled",
          exitCode: EXIT_CODES.INTERRUPTED,
          message: `Stopped following the ${noun} run ${value(latest.id)}. It keeps running.`,
        },
        { cause: error },
      );
    } else {
      const failure = toCommandError(error, association.instance.env);
      const checkLater = `Check it later with \`${command} status ${latest.id}\`.`;
      const gaveUp = error instanceof CamsClientError && error.retryable;

      throw new CommandError(
        {
          code: failure.code,
          exitCode: failure.exitCode,
          hint: gaveUp
            ? checkLater
            : [failure.hint, checkLater].filter(Boolean).join("\n"),
          message: gaveUp
            ? `Stopped following the ${noun} run ${value(latest.id)}: CAMS did not answer ${maxConsecutiveFailures} times in a row.`
            : failure.message,
        },
        { cause: error },
      );
    }
  } finally {
    clearTimeout(timer);
    process.removeListener("SIGINT", onInterrupt);
  }

  if (latest.status === "failed") {
    throw createRunFailedError(operation, latest);
  }

  return { run: latest, timedOut };
}
