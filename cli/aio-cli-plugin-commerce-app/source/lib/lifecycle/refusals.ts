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
import { formatCommand, formatList } from "@adobe/aio-cli-lib-commerce/output";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError, isRunFinished } from "@aio-commerce-sdk/cams-client";

import { ASSOCIATE_HINT, CAMS_NAME, NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { findLatestRun } from "#lib/lifecycle/read-run";
import {
  describeRun,
  OPERATIONS,
  operationCommand,
  statusCommand,
} from "#lib/lifecycle/run";

import type {
  InProgressRefusal,
  LifecycleOperation,
  LifecycleRefusal,
  PlanningIssue,
  RunStatus,
  UpgradeConflictRefusal,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/**
 * What to do when the app needs to be installed.
 *
 * @param appArgs - The association's `appArgs`.
 */
export function createInstallHint(appArgs: readonly string[]) {
  return `Run \`${formatCommand(operationCommand("install", [], appArgs))}\`.`;
}

/** The message of an operation that needs the app installed. */
export const NOT_INSTALLED =
  "The app is not installed on the Commerce instance.";

/** The message of an upgrade refused for another one. */
export const UPGRADE_CONFLICT =
  "Another upgrade of this app is in progress or an automatic upgrade is pending.";

/**
 * Describes the run an `in-progress` refusal names, or says that another run is in progress when it
 * names none that still runs.
 *
 * @param refusal - The `in-progress` refusal, with its run when CAMS named one.
 */
export function describeRunInProgress(refusal: InProgressRefusal) {
  const { run } = refusal;
  return run && !isRunFinished(run)
    ? describeRun(run.operation, run)
    : "Another run is in progress.";
}

/**
 * Creates the `plan-blocked` error of a plan whose issues keep it from starting. The hint lists the
 * blocking issues.
 *
 * @param operation - The operation of the plan.
 * @param issues - The plan's issues, blocking or not.
 */
export function createPlanBlockedError(
  operation: LifecycleOperation,
  issues: PlanningIssue[],
) {
  const blocking = issues
    .filter((issue) => issue.blocking)
    .map((issue) => issue.message);

  return new CommandError({
    code: "plan-blocked",
    hint: blocking.length > 0 ? formatList(blocking) : undefined,
    message: `The ${OPERATIONS[operation].noun} plan has issues that keep it from starting.`,
  });
}

/**
 * Turns a CAMS refusal into the command's error: its code passes through, with one of our messages
 * and a hint about what to do next. CAMS's own message goes in `details.service`.
 *
 * @param operation - The operation that CAMS refused.
 * @param refusal - What CAMS answered instead of doing the operation.
 * @param appArgs - The association's `appArgs`.
 */
export function toRefusalError(
  operation: LifecycleOperation,
  refusal: LifecycleRefusal,
  appArgs: readonly string[],
) {
  const { noun } = OPERATIONS[operation];
  const command = formatCommand(operationCommand(operation, [], appArgs));
  const refused = (
    message: string,
    hint?: string,
    next: { command: string[]; label: string }[] = [],
  ) =>
    new CommandError({
      code: refusal.kind,
      details: {
        service: {
          code: refusal.kind,
          message: refusal.message,
          name: CAMS_NAME,
        },
      },
      hint,
      message,
      next,
    });

  const fallback = `The ${noun} was refused with ${refusal.kind}.`;

  switch (refusal.kind) {
    case "already-current": {
      return refused(OPERATIONS[operation].alreadyCurrent ?? fallback);
    }

    case "in-progress": {
      const { run } = refusal;
      const follow =
        run?.operation === undefined || isRunFinished(run)
          ? []
          : [
              {
                command: [
                  ...statusCommand(run.operation, run.id, appArgs),
                  "--follow",
                ],
                label: "To follow it, run",
              },
            ];

      return refused(
        describeRunInProgress(refusal),
        `Wait for it to end, then run \`${command}\` again.`,
        follow,
      );
    }

    case "missing-required-configuration": {
      const fields =
        refusal.fields.length > 0
          ? refusal.fields.join(", ")
          : "the required fields";

      return refused(
        `The app needs configuration before the ${noun} can start.`,
        `Set ${fields} in the app's global configuration, then run \`${command}\` again.`,
      );
    }

    case "not-associated": {
      return refused(NOT_ASSOCIATED_MESSAGE, ASSOCIATE_HINT);
    }

    case "not-installed": {
      return refused(NOT_INSTALLED, createInstallHint(appArgs));
    }

    case "plan-blocked": {
      return createPlanBlockedError(operation, refusal.issues);
    }

    case "stale-plan": {
      return refused(
        fallback,
        `Run \`${formatCommand(operationCommand(operation, ["preview"], appArgs))}\` again and start the new plan.`,
      );
    }

    case "upgrade-conflict": {
      return refused(
        UPGRADE_CONFLICT,
        `Follow it with \`${formatCommand(operationCommand("upgrade", ["status", "--follow"], appArgs))}\`.`,
      );
    }

    default: {
      return refused(fallback);
    }
  }
}

/**
 * Finds the run that a start refused as already in progress, so the command follows it instead.
 *
 * @param association - The association whose app CAMS refused to start.
 * @param operation - The operation that CAMS refused.
 * @param refusal - The refusal, which may name the run.
 *
 * @throws A {@link CommandError} If no run of this operation is in progress.
 */
export async function adoptRunInProgress(
  association: Association,
  operation: LifecycleOperation,
  refusal: InProgressRefusal | UpgradeConflictRefusal,
) {
  let run: RunStatus | null;

  try {
    run =
      (refusal.kind === "in-progress" ? refusal.run : null) ??
      (await findLatestRun(association, operation));
  } catch (error) {
    // CAMS answers 404 for a status history run that an older app version no longer reports.
    if (error instanceof CamsClientError && error.status === HTTP_NOT_FOUND) {
      throw toRefusalError(operation, refusal, association.appArgs);
    }

    throw error;
  }

  if (
    !run ||
    isRunFinished(run) ||
    (run.operation !== undefined && run.operation !== operation)
  ) {
    throw toRefusalError(operation, refusal, association.appArgs);
  }

  return run;
}
