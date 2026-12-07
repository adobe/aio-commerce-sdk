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
  LifecycleCommand,
  runFlags,
} from "#lib/lifecycle/command";
import { toRefusalError } from "#lib/lifecycle/refusals";
import { OPERATIONS } from "#lib/lifecycle/run";

import type { Association } from "#lib/cams";

export default class Install extends LifecycleCommand<typeof Install> {
  public static override summary =
    "Install the app on the Commerce instance it is associated with.";

  public static override description =
    "Asks the app for a new installation plan, prints it and, on a terminal, asks before it starts that plan. Without a terminal it starts the plan it printed. An app without plans installs without one. With --plan, it starts a plan that `aio commerce app install preview` printed, without asking. A start that finds an installation in progress follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already installed.";

  public static override flags = {
    ...runFlags,
    ...commerceFlags.yes,
    plan: createPlanFlag("install"),
  };

  public async run() {
    const association = await this.requireAssociation(this.flags.instance);
    const outcome = await this.start(association);

    switch (outcome.kind) {
      case "started":
      case "in-progress": {
        return await this.settleStart(
          association,
          "install",
          outcome,
          this.flags.follow,
        );
      }

      case "installed": {
        this.output.log.success("Installed the app. It had nothing to run.");
        return outcome;
      }

      case "already-current": {
        this.output.log.info(OPERATIONS.install.alreadyCurrent);
        return { kind: outcome.kind };
      }

      case "not-installable": {
        return await this.requireInstalled(association, outcome);
      }

      default: {
        throw toRefusalError("install", outcome);
      }
    }
  }

  /**
   * Starts the installation with `--plan`, else with the plan of a new preview, which it prints
   * and confirms on a terminal, else without a plan when the app has none.
   *
   * @param association - The association whose app to install.
   *
   * @returns The start's outcome, or the preview's refusal.
   */
  private async start(association: Association) {
    const { client, extensionId, instance } = association;

    if (this.flags.plan !== undefined) {
      return await client.startInstallation({
        extensionId,
        planId: this.flags.plan,
      });
    }

    const preview = await client.previewInstallation({ extensionId });
    let planId: string | undefined;

    if (preview.kind === "planned") {
      planId = this.reportPlan("install", preview.preview);
    } else if (preview.kind === "validated" || preview.kind === "no-plan") {
      this.output.log.info("The app has no installation plan.");
    } else {
      return preview;
    }

    if (this.input.interactive) {
      await this.confirm({
        action: "install",
        target: `the app on ${instance.baseUrl}`,
      });
    }

    return await client.startInstallation({ extensionId, planId });
  }
}
