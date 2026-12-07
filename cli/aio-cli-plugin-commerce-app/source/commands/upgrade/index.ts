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

import {
  createPlanFlag,
  createStartStep,
  LifecycleCommand,
  runFlags,
} from "#lib/lifecycle/command";
import { toRefusalError } from "#lib/lifecycle/refusals";
import { OPERATIONS } from "#lib/lifecycle/run";

import type { Association } from "#lib/cams";

export default class Upgrade extends LifecycleCommand<typeof Upgrade> {
  public static override summary = "Upgrade the app to the deployed version.";
  public static override description =
    "Asks the app for a new upgrade plan, prints it and asks before it starts that plan, since a plan can also clean up what drifted from the app's config. Without a terminal it needs --yes, or --plan with a plan that `aio commerce app upgrade preview` printed, which it starts without asking. A start that finds an upgrade in progress, such as one the deploy hook started, follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already up to date.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --plan <PLAN_ID>",
    "<%= config.bin %> <%= command.id %> --yes --follow --timeout 20m",
  ];

  public static override flags = {
    ...commerceFlags.json,
    ...runFlags,
    ...commerceFlags.yes,
    plan: createPlanFlag("upgrade"),
  };

  public async run() {
    const association = await this.requireAssociation(this.flags.instance);
    const outcome = await this.start(association);

    switch (outcome.kind) {
      case "started":
      case "in-progress":
      case "upgrade-conflict": {
        return await this.settleStart(
          association,
          "upgrade",
          outcome,
          this.flags.follow,
        );
      }

      case "already-current": {
        this.output.log.info(OPERATIONS.upgrade.alreadyCurrent);
        return { kind: outcome.kind };
      }

      default: {
        throw toRefusalError("upgrade", outcome);
      }
    }
  }

  /**
   * Starts the upgrade with `--plan`, else with the plan of a new preview, which it prints and
   * confirms on a terminal.
   *
   * @param association - The association whose app to upgrade.
   *
   * @returns The start's outcome, or the preview's refusal.
   */
  private async start(association: Association) {
    const { client, extensionId, instance } = association;

    if (this.flags.plan !== undefined) {
      return await client.startUpgrade({
        extensionId,
        planId: this.flags.plan,
      });
    }

    const step = createStartStep("upgrade", instance);

    // A preview stores a plan, so a command that can't ask refuses before it.
    if (!this.input.interactive) {
      await this.confirm(step);
    }

    const preview = await client.previewUpgrade({ extensionId });

    if (preview.kind !== "planned") {
      return preview;
    }

    const planId = this.reportPlan("upgrade", preview.preview);

    await this.confirm(step);

    return await client.startUpgrade({ extensionId, planId });
  }
}
