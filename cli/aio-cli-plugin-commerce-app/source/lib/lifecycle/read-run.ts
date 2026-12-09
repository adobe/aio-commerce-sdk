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
import { emphasize, formatCommand } from "@adobe/aio-cli-lib-commerce/output";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError, isRunFinished } from "@aio-commerce-sdk/cams-client";

import { CAMS_NAME } from "#lib/cams";
import { getRunCalls, OPERATIONS, operationCommand } from "#lib/lifecycle/run";

import type {
  Extension,
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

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
 * @param appArgs - The association's `appArgs`.
 * @param cause - CAMS's answer that it has no such run, whose code and message go in
 * `details.service`.
 */
export function createRunNotFoundError(
  operation: LifecycleOperation,
  runId: string | undefined,
  appArgs: readonly string[],
  cause?: CamsClientError,
) {
  const { noun } = OPERATIONS[operation];
  const command = (...words: string[]) =>
    formatCommand(operationCommand(operation, words, appArgs));
  return new CommandError(
    {
      code: "run-not-found",
      details: cause && {
        service: { code: cause.code, message: cause.message, name: CAMS_NAME },
      },
      exit: "not-found",
      hint:
        runId === undefined
          ? `Start one with \`${command()}\`.`
          : `Run \`${command("status")}\` without a run id to see the newest ${noun} run.`,
      message:
        runId === undefined
          ? `The app has no ${noun} run.`
          : `The app has no ${noun} run ${emphasize(runId)}.`,
    },
    { cause },
  );
}

/**
 * Reads a run that the user named by its id, reporting the service's 404 as `run-not-found`.
 *
 * @param operation - The operation of the run.
 * @param runId - The run.
 * @param appArgs - The association's `appArgs`.
 * @param read - Reads the run from CAMS.
 *
 * @throws A {@link CommandError} `run-not-found` If CAMS has no such run of the operation.
 */
async function readNamedRun(
  operation: LifecycleOperation,
  runId: string,
  appArgs: readonly string[],
  read: () => Promise<RunStatus>,
) {
  try {
    return await read();
  } catch (error) {
    if (error instanceof CamsClientError && error.status === HTTP_NOT_FOUND) {
      throw createRunNotFoundError(operation, runId, appArgs, error);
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
    ? await readNamedRun(operation, runId, association.appArgs, () =>
        getRun({ extensionId, runId }),
      )
    : await findLatestRun(association, operation);

  if (!run) {
    throw createRunNotFoundError(operation, undefined, association.appArgs);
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
    return await readNamedRun(operation, runId, association.appArgs, () =>
      syncRun({ extensionId, runId }),
    );
  }

  const run = await readRun(association, operation, undefined);
  return isRunFinished(run)
    ? run
    : await syncRun({ extensionId, runId: run.id });
}
