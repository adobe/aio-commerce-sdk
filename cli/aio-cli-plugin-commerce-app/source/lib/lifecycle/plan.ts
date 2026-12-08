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

import { Flags } from "@oclif/core";

import { OPERATIONS } from "#lib/lifecycle/run";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type {
  CommerceInstance,
  LifecycleOperation,
  Plan,
} from "@aio-commerce-sdk/cams-client";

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
export function listPlanOperations({ domains }: Plan) {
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
