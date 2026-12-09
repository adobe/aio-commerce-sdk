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

import { LifecycleCommand, OUTCOMES, runFlags } from "#lib/lifecycle/command";
import { createPlanFlag, createStartStep } from "#lib/lifecycle/plan";
import { toRefusalError } from "#lib/lifecycle/refusals";
import { OPERATIONS } from "#lib/lifecycle/run";

import type { Association } from "#lib/cams";

export default class Upgrade extends LifecycleCommand<typeof Upgrade> {
  public static override summary =
    "Upgrade the app on its associated instance to the deployed version";

  public static override description =
    "The Commerce App Management Service makes an upgrade plan, and the command shows it and asks before it starts it, since the plan can also clean up what drifted from the app's config. Without a terminal, pass --yes, or --plan with a plan from aio commerce app upgrade preview. When an upgrade is already running, such as one the deploy hook started, the command follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already up to date.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --plan <PLAN_ID>",
    "<%= config.bin %> <%= command.id %> --yes --follow --timeout 20m",
  ];

  public static override usage =
    "<%= command.id %> [--plan <id>] [--follow [--timeout <duration>]] [--json] [-y] [-i <instance>] [--workspace <id> | --extension <id>]";

  public static override flags = {
    ...commerceFlags.json,
    ...runFlags,
    yes: {
      ...commerceFlags.yes.yes,
      description: "Start the plan without asking.",
    },
    plan: createPlanFlag("upgrade"),
  };

  public async run() {
    const association = await this.requireAssociation(this.flags);
    this.requireNamedApp(this.flags);
    return { ...(await this.upgrade(association)), target: association.target };
  }

  /**
   * Starts the upgrade and reports how it went.
   *
   * @param association - The association whose app to upgrade.
   *
   * @throws A {@link CommandError} If CAMS refused it, or the run failed while the command
   * followed it.
   */
  private async upgrade(association: Association) {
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
        return { outcome: OUTCOMES[outcome.kind] };
      }

      default: {
        throw toRefusalError("upgrade", outcome, association.appArgs);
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
    const { client, extensionId } = association;

    if (this.flags.plan !== undefined) {
      const planId = this.flags.plan;
      return await this.output.spinner(
        "Starting the upgrade",
        async () => await client.startUpgrade({ extensionId, planId }),
      );
    }

    const step = createStartStep(
      "upgrade",
      association,
      this.nameInstance(association.instance),
    );

    // A preview stores a plan, so a command that can't ask refuses before it.
    if (!this.input.interactive) {
      await this.confirm(step);
    }

    const preview = await this.output.spinner(
      "Planning the upgrade",
      async () => await client.previewUpgrade({ extensionId }),
    );

    if (preview.kind !== "planned") {
      return preview;
    }

    const planId = this.reportPlan("upgrade", preview.preview);

    await this.confirm(step);

    return await this.output.spinner(
      "Starting the upgrade",
      async () => await client.startUpgrade({ extensionId, planId }),
    );
  }
}
