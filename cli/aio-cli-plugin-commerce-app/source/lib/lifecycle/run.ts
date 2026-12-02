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
  CamsClientError,
  DEFAULT_MAX_CONSECUTIVE_FAILURES,
  isRunFinished,
} from "@aio-commerce-sdk/cams-client";
import { Errors } from "@oclif/core";

import { toCommandError } from "#lib/command";
import { CommandError, ExitCode } from "#lib/errors";
import { runStatus, value } from "#lib/output/style";

import type {
  FollowRunOptions as CamsFollowRunOptions,
  Extension,
  LIFECYCLE_OPERATIONS,
  RunParams,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";
import type { RunProgress } from "#lib/lifecycle/progress";
import type { Output } from "#lib/output/streams";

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

/** The calls of the CAMS client that read and follow the runs of one operation. */
export type RunCalls = {
  followRun: (
    params: RunParams,
    options?: CamsFollowRunOptions,
  ) => AsyncGenerator<RunStatus, void>;
  getRun: (params: RunParams) => Promise<RunStatus>;
};

/** The abort reason of a follow that reached its timeout. */
const TIMED_OUT = Symbol("timed-out");
/** The abort reason of a follow that the user interrupted with Ctrl-C. */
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
 * The error of a run that ended `failed`: its error key as the code, its error message as the hint,
 * and its execution activation in the message, with the error key too when the error has no
 * message.
 */
export function runFailedError(operation: Operation, run: RunStatus) {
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
 * The id of the newest installation or uninstallation run in the extension's status history.
 *
 * @param extension - The extension, with its status history.
 * @param operation - The operation whose runs to look for.
 */
export function historyRunId(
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
 * @returns The run, or `null` when there is none.
 */
export async function findLatestRun(
  association: Association,
  operation: Operation,
  getRun: RunCalls["getRun"],
) {
  const { client, extensionId } = association;

  if (operation === "upgrade") {
    return await client.getLatestUpgradeRun({ extensionId });
  }

  const extension = await client.getExtensionById({ extensionId });
  const runId = historyRunId(extension, operation);
  return runId === undefined ? null : await getRun({ extensionId, runId });
}

/**
 * Reads a run without changing anything: the given one, or the newest one of the operation.
 *
 * @throws A {@link CommandError} If no run id is given and the operation never ran.
 */
export async function readRun(
  association: Association,
  operation: Operation,
  getRun: RunCalls["getRun"],
  runId: string | undefined,
) {
  const { extensionId } = association;
  const run = runId
    ? await getRun({ extensionId, runId })
    : await findLatestRun(association, operation, getRun);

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

/** The options of {@link followRun}. */
type FollowRunOptions = {
  association: Association;
  follow: RunCalls["followRun"];
  /** How many polls in a row may fail before following stops. */
  maxConsecutiveFailures?: number;
  operation: Operation;
  output: Output;
  /** Prints the run after each poll, and each poll that is tried again. */
  progress?: RunProgress;
  /** The run to follow. */
  run: RunStatus;
  /** How long to follow the run, without a limit when unset. */
  timeoutMs?: number;
};

/** The loop of {@link followRun}: a failed run is returned, not thrown. */
async function syncUntilEnd(options: FollowRunOptions) {
  const {
    association,
    follow,
    maxConsecutiveFailures = DEFAULT_MAX_CONSECUTIVE_FAILURES,
    operation,
    output,
    progress,
    timeoutMs,
  } = options;

  if (isRunFinished(options.run)) {
    return { run: options.run, timedOut: false };
  }

  const { command, noun } = OPERATIONS[operation];
  let latest = options.run;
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
    const runs = follow(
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

    return { run: latest, timedOut: false };
  } catch (error) {
    if (controller.signal.reason === TIMED_OUT) {
      return { run: latest, timedOut: true };
    }

    if (controller.signal.reason === INTERRUPTED) {
      output.stderrLog.warn(
        `Stopped following the ${noun} run ${value(latest.id)}. It keeps running.`,
      );

      Errors.exit(ExitCode.Interrupted);
    }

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
