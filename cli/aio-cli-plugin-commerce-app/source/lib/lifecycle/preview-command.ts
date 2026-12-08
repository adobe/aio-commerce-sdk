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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { formatCommand } from "@adobe/aio-cli-lib-commerce/output";

import { appFlags, associatedInstanceFlag } from "#lib/flags";
import { LifecycleCommand } from "#lib/lifecycle/command";
import { describePlan } from "#lib/lifecycle/plan";
import {
  createPlanBlockedError,
  describeRunInProgress,
  toRefusalError,
} from "#lib/lifecycle/refusals";
import { OPERATIONS, operationCommand } from "#lib/lifecycle/run";

import type { CommandError } from "@adobe/aio-cli-lib-commerce";
import type {
  InstallationPreviewOutcome,
  LifecycleOperation,
  UninstallationPreviewOutcome,
  UpgradePreviewOutcome,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/**
 * Base of the `preview` commands, which ask the app for a plan of their operation without starting
 * it.
 */
export abstract class PreviewCommand extends LifecycleCommand<
  typeof PreviewCommand
> {
  public static override usage =
    "<%= command.id %> [-i <instance>] [--workspace <id> | --extension <id>] [--json]";
  public static override flags = {
    ...commerceFlags.json,
    ...appFlags,
    instance: associatedInstanceFlag,
  };

  /**
   * Prints what the app answered to a preview of the operation, and returns it as the command's
   * result. A plan is the result on stdout: its rows on a terminal, its id elsewhere.
   *
   * @param association - The association whose app previewed the operation.
   * @param operation - The operation previewed, whose command and noun the messages name.
   * @param outcome - The answer of the client's preview call for the operation.
   *
   * @throws A {@link CommandError} If CAMS refused the preview.
   */
  protected async reportPreview(
    association: Association,
    operation: LifecycleOperation,
    outcome:
      | InstallationPreviewOutcome
      | UninstallationPreviewOutcome
      | UpgradePreviewOutcome,
  ) {
    const { noun } = OPERATIONS[operation];
    const { appArgs } = association;
    const command = formatCommand(operationCommand(operation, [], appArgs));
    const { log } = this.output;

    switch (outcome.kind) {
      case "planned": {
        const { plan } = outcome.preview;

        if (plan.issues.some((issue) => issue.blocking)) {
          throw createPlanBlockedError(operation, plan.issues);
        }

        this.output.receipt(plan.id, describePlan(plan));

        for (const issue of plan.issues) {
          log.warn.tight(issue.message);
        }

        log.info(
          `The app keeps this plan as its pending ${noun} plan, in place of any earlier one.`,
        );
        this.output.next({
          command: operationCommand(operation, ["--plan", plan.id], appArgs),
          label: "To start it, run",
        });

        return outcome;
      }

      case "validated":
      case "no-plan": {
        log.info(
          `The app has no ${noun} plan. \`${command}\` starts the ${noun} without one.`,
        );

        return outcome;
      }

      case "already-current": {
        log.info(OPERATIONS[operation].alreadyCurrent ?? outcome.message);
        return { kind: outcome.kind };
      }

      case "not-installable": {
        return await this.requireInstalled(association, outcome);
      }

      case "in-progress": {
        log.info(describeRunInProgress(outcome));
        return { kind: outcome.kind, run: outcome.run };
      }

      default: {
        throw toRefusalError(operation, outcome, appArgs);
      }
    }
  }
}
