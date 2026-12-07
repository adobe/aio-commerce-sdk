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
import { isRunFinished } from "@aio-commerce-sdk/cams-client";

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
    reason = ` Its error is ${error.key}.`;
  }

  const execution = run.activations?.execution;
  const activation =
    execution === undefined ? "" : ` Its execution activation is ${execution}.`;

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
      exit: "not-found",
      hint: `Start one with \`${OPERATIONS[operation].command}\`.`,
      message: `The app has no ${OPERATIONS[operation].noun} run.`,
    });
  }

  return run;
}
