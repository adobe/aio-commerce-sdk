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
import { ALREADY_INSTALLED, refusalError } from "#lib/lifecycle/refusals";

import type { Association } from "#lib/cams";

export default class Install extends LifecycleCommand<typeof Install> {
  public static override summary =
    "Install the app on the Commerce instance it is associated with.";

  public static override description =
    "Starts the installation with PLAN-ID, else with the plan that a new preview returns, or without a plan when the app has none. A start that finds an installation in progress follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already installed.";

  public static override args = {
    "plan-id": Args.string({
      description:
        "The plan to start, as `aio commerce app install preview` returned it.",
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
      case "in-progress": {
        return await this.settleStart(
          association,
          "install",
          {
            followRun: client.followInstallationRun,
            getRun: client.getInstallationRun,
          },
          outcome,
          this.flags,
        );
      }

      case "installed": {
        this.output.log.success("Installed the app. It had nothing to run.");
        return outcome;
      }

      case "already-current": {
        this.output.log.info(ALREADY_INSTALLED);
        return outcome;
      }

      case "not-installable": {
        return await this.requireInstalled(association, outcome);
      }

      default: {
        throw refusalError("install", outcome);
      }
    }
  }

  /**
   * Starts the installation with PLAN-ID, else with the plan of a new preview, which it prints,
   * else without a plan when the app has none.
   *
   * @param association - The association whose app to install.
   * @returns The start's outcome, or the preview's refusal.
   */
  private async start({ client, extensionId }: Association) {
    let planId = this.args["plan-id"];

    if (planId === undefined) {
      const preview = await client.previewInstallation({ extensionId });

      if (preview.kind === "planned") {
        this.reportPlan(preview.preview);
        planId = preview.preview.plan.id;
      } else if (preview.kind !== "validated" && preview.kind !== "no-plan") {
        return preview;
      }
    }

    return await client.startInstallation({ extensionId, planId });
  }
}
