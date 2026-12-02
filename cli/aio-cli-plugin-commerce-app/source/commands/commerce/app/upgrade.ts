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

import { Args } from "@oclif/core";

import { readWorkspace } from "#aio/config";
import { associatedInstanceFlag, followFlags } from "#base/flags";
import { requireAssociation } from "#cams/association";
import {
  adoptRunInProgress,
  LifecycleCommand,
  refusalError,
} from "#cams/lifecycle";

import type { UpgradeStartOutcome } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";

export default class Upgrade extends LifecycleCommand<typeof Upgrade> {
  public static override summary = "Upgrade the app to the deployed version.";

  public static override description =
    "Starts the upgrade with PLAN-ID, else with the plan that a new preview returns. A start that finds an upgrade in progress, such as one the deploy hook started, follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already up to date.";

  public static override enableJsonFlag = true;

  public static override args = {
    "plan-id": Args.string({
      description:
        "The plan to start, as `aio commerce app upgrade preview` returned it.",
    }),
  };

  public static override flags = {
    ...followFlags,
    instance: associatedInstanceFlag,
  };

  public async run() {
    const association = await requireAssociation(
      readWorkspace(),
      this.flags.instance,
    );

    const { outcome, reportedPlan } = await this.start(
      association,
      this.args["plan-id"],
    );

    switch (outcome.kind) {
      case "started":
      case "in-progress":
      case "upgrade-conflict": {
        const run =
          outcome.kind === "started"
            ? outcome.run
            : await adoptRunInProgress(association, "upgrade", outcome);

        return await this.settleStartedRun({
          association,
          afterPlan: reportedPlan,
          follow: this.flags.follow,
          kind: outcome.kind === "started" ? "started" : "in-progress",
          operation: "upgrade",
          run,
          timeoutMs: this.flags.timeout,
        });
      }

      case "already-current": {
        this.report("The app is already up to date.");

        return outcome;
      }

      default: {
        throw refusalError("upgrade", outcome);
      }
    }
  }

  /**
   * Starts the upgrade with the plan, else with the plan of a new preview.
   * @returns The outcome, and whether it printed the plan of a new preview.
   */
  private async start(association: Association, planId: string | undefined) {
    const { client, extensionId } = association;

    if (planId) {
      return {
        outcome: await client.startUpgrade({ extensionId, planId }),
        reportedPlan: false,
      };
    }

    const preview = await client.previewUpgrade({ extensionId });

    if (preview.kind !== "planned") {
      return {
        outcome: preview satisfies UpgradeStartOutcome,
        reportedPlan: false,
      };
    }

    this.reportPlan(preview.preview);

    return {
      outcome: await client.startUpgrade({
        extensionId,
        planId: preview.preview.plan.id,
      }),
      reportedPlan: true,
    };
  }
}
