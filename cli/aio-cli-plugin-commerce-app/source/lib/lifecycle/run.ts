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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError, isRunFinished } from "@aio-commerce-sdk/cams-client";

import { CAMS_NAME } from "#lib/cams";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type {
  Extension,
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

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
 * The command that shows a run of the operation, as its words.
 *
 * @param operation - The operation of the run.
 * @param runId - The run.
 */
export function statusCommand(operation: LifecycleOperation, runId: string) {
  return [...OPERATIONS[operation].command.split(" "), "status", runId];
}

/**
 * Picks the calls of the association's CAMS client that read and sync the runs of an operation.
 *
 * @param association - The association whose client to use.
 * @param operation - The operation of the runs.
 */
export function getRunCalls(
  association: Association,
  operation: LifecycleOperation,
) {
  const { client } = association;

  switch (operation) {
    case "install": {
      return {
        getRun: client.getInstallationRun,
        syncRun: client.syncInstallationRun,
      };
    }

    case "uninstall": {
      return {
        getRun: client.getUninstallationRun,
        syncRun: client.syncUninstallationRun,
      };
    }

    default: {
      return {
        getRun: client.getUpgradeRun,
        syncRun: client.syncUpgradeRun,
      };
    }
  }
}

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
  return `The ${noun}run ${run.id} ${verb}${run.status}.`;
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
    : `${describeRun(operation, run)} The app is now at version ${version}.`;
}

/** The deepest step of a run's tree that failed. */
function findFailedStep(
  step: RunStatus["step"],
): RunStatus["step"] | undefined {
  for (const child of step.children) {
    const failed = findFailedStep(child);

    if (failed) {
      return failed;
    }
  }

  return step.status === "failed" ? step : undefined;
}

/**
 * What people need about a failed run: the step that failed, the app's message and its error key
 * as rows, and the command that reads the logs of the activation that ran it.
 *
 * @param run - The failed run.
 */
export function describeFailure(run: RunStatus) {
  const { error } = run;
  const step = findFailedStep(run.step);
  const execution = run.activations?.execution;
  const rows: Row[] = [];

  if (step) {
    rows.push(["Step", step.meta.label || step.name]);
  }

  if (error?.message) {
    rows.push(["App's message", error.message]);
  }

  if (error) {
    rows.push(["Error", error.key]);
  }

  const next =
    execution === undefined
      ? []
      : [
          {
            command: ["aio", "rt", "activation", "logs", execution],
            label: "To read the app's logs, run",
          },
        ];

  return { next, rows, step };
}

/**
 * Creates the `run-failed` error of a run that failed, with the run, its failed step and the app's
 * error in `details`.
 *
 * @param operation - The operation of the run.
 * @param run - The failed run, with its error and activations when CAMS sent them.
 */
export function createRunFailedError(
  operation: LifecycleOperation,
  run: RunStatus,
) {
  const { activations, error } = run;
  const { next, rows, step } = describeFailure(run);
  const again = `Fix the cause, then run \`${OPERATIONS[operation].command}\` again.`;

  return new CommandError({
    code: "run-failed",
    details: {
      activations,
      error: error && { key: error.key, message: error.message },
      operation,
      runId: run.id,
      step: step?.path,
    },
    hint:
      operation === "uninstall" ? `The app stays associated. ${again}` : again,
    message: describeRun(operation, run),
    next,
    rows,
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
 * Creates the `run-not-found` error of a run the app doesn't have.
 *
 * @param operation - The operation of the run.
 * @param runId - The run that was asked for, or `undefined` when the newest one was.
 * @param cause - CAMS's answer that it has no such run, whose code and message go in
 * `details.service`.
 */
export function createRunNotFoundError(
  operation: LifecycleOperation,
  runId: string | undefined,
  cause?: CamsClientError,
) {
  const { command, noun } = OPERATIONS[operation];
  return new CommandError(
    {
      code: "run-not-found",
      details: cause && {
        service: { code: cause.code, message: cause.message, name: CAMS_NAME },
      },
      exit: "not-found",
      hint: runId
        ? `Run \`${command} status\` without a run id to see the newest ${noun} run.`
        : `Start one with \`${command}\`.`,
      message: runId
        ? `The app has no ${noun} run ${runId}.`
        : `The app has no ${noun} run.`,
    },
    { cause },
  );
}

/**
 * Reads a run that the user named by its id, reporting the service's 404 as `run-not-found`.
 *
 * @param operation - The operation of the run.
 * @param runId - The run.
 * @param read - Reads the run from CAMS.
 *
 * @throws A {@link CommandError} `run-not-found` If CAMS has no such run of the operation.
 */
async function readNamedRun(
  operation: LifecycleOperation,
  runId: string,
  read: () => Promise<RunStatus>,
) {
  try {
    return await read();
  } catch (error) {
    if (error instanceof CamsClientError && error.status === HTTP_NOT_FOUND) {
      throw createRunNotFoundError(operation, runId, error);
    }

    throw error;
  }
}

/**
 * Reads a run without changing anything: the given one, or the newest one of the operation.
 *
 * @param association - The association whose app runs the operation.
 * @param operation - The operation of the run.
 * @param runId - The run to read, or `undefined` for the newest one.
 *
 * @throws A {@link CommandError} `run-not-found` If the given run doesn't exist, or no run id is given
 * and the operation never ran.
 */
export async function readRun(
  association: Association,
  operation: LifecycleOperation,
  runId: string | undefined,
) {
  const { extensionId } = association;
  const { getRun } = getRunCalls(association, operation);
  const run = runId
    ? await readNamedRun(operation, runId, () => getRun({ extensionId, runId }))
    : await findLatestRun(association, operation);

  if (!run) {
    throw createRunNotFoundError(operation, undefined);
  }

  return run;
}

/**
 * Syncs a run once, which records its progress in CAMS: the given one, or the newest one of the
 * operation when it hasn't ended.
 *
 * @param association - The association whose app runs the operation.
 * @param operation - The operation of the run.
 * @param runId - The run to sync, or `undefined` for the newest one.
 *
 * @throws A {@link CommandError} `run-not-found` If the given run doesn't exist, or no run id is given
 * and the operation never ran.
 */
export async function syncRunOnce(
  association: Association,
  operation: LifecycleOperation,
  runId: string | undefined,
) {
  const { extensionId } = association;
  const { syncRun } = getRunCalls(association, operation);

  if (runId) {
    return await readNamedRun(operation, runId, () =>
      syncRun({ extensionId, runId }),
    );
  }

  const run = await readRun(association, operation, undefined);
  return isRunFinished(run)
    ? run
    : await syncRun({ extensionId, runId: run.id });
}

/**
 * Finds a run among the workspace's removed associations without changing anything: the given
 * one, or the newest run of the operation across them.
 *
 * @param associations - The removed associations.
 * @param operation - The operation of the run.
 * @param runId - The run to find, or `undefined` for the newest one.
 *
 * @returns The run and the association it belongs to, or `undefined` when none of them has it.
 */
export async function findRemovedRun(
  associations: Association[],
  operation: LifecycleOperation,
  runId: string | undefined,
) {
  const found = await Promise.all(
    associations.map(async (association) => {
      try {
        return {
          association,
          run: await readRun(association, operation, runId),
        };
      } catch (error) {
        if (error instanceof CommandError && error.code === "run-not-found") {
          return null;
        }

        throw error;
      }
    }),
  );

  return found
    .filter((entry) => entry !== null)
    .toSorted(
      (left, right) =>
        Date.parse(right.run.startedAt) - Date.parse(left.run.startedAt),
    )[0];
}
