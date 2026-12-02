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

import { associatedInstanceFlag } from "#lib/aio/instance";
import { followFlags, LifecycleCommand } from "#lib/lifecycle/command";
import { refusalError, UP_TO_DATE } from "#lib/lifecycle/refusals";

import type { Association } from "#lib/cams";

export default class Upgrade extends LifecycleCommand<typeof Upgrade> {
  public static override summary = "Upgrade the app to the deployed version.";
  public static override description =
    "Starts the upgrade with PLAN-ID, else with the plan that a new preview returns. A start that finds an upgrade in progress, such as one the deploy hook started, follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already up to date.";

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
    const association = await this.requireAssociation(this.flags);
    const { client } = association;
    const outcome = await this.start(association);

    switch (outcome.kind) {
      case "started":
      case "in-progress":
      case "upgrade-conflict": {
        return await this.settleStart(
          association,
          "upgrade",
          { followRun: client.followUpgradeRun, getRun: client.getUpgradeRun },
          outcome,
          this.flags,
        );
      }

      case "already-current": {
        this.output.log.info(UP_TO_DATE);
        return outcome;
      }

      default: {
        throw refusalError("upgrade", outcome);
      }
    }
  }

  /**
   * Starts the upgrade with PLAN-ID, else with the plan of a new preview, which it prints.
   *
   * @param association - The association whose app to upgrade.
   * @returns The start's outcome, or the preview's refusal.
   */
  private async start({ client, extensionId }: Association) {
    let planId = this.args["plan-id"];

    if (planId === undefined) {
      const preview = await client.previewUpgrade({ extensionId });

      if (preview.kind !== "planned") {
        return preview;
      }

      this.reportPlan(preview.preview);
      planId = preview.preview.plan.id;
    }

    return await client.startUpgrade({ extensionId, planId });
  }
}
