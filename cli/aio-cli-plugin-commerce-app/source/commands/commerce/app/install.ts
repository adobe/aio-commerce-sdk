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
  confirmInstalled,
  LifecycleCommand,
  refusalError,
} from "#cams/lifecycle";

import type { InstallationStartOutcome } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";

export default class Install extends LifecycleCommand<typeof Install> {
  public static override summary =
    "Install the app on the Commerce instance it is associated with.";

  public static override description =
    "Starts the installation with PLAN-ID, else with the plan that a new preview returns, or without a plan when the app has none. A start that finds an installation in progress follows that run instead. A background process follows the run after the command ends. Exits with 0 when the app is already installed.";

  public static override enableJsonFlag = true;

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
      case "in-progress": {
        const run =
          outcome.kind === "started"
            ? outcome.run
            : await adoptRunInProgress(association, "install", outcome);

        return await this.settleStartedRun({
          association,
          follow: this.flags.follow,
          afterPlan: reportedPlan,
          kind: outcome.kind,
          operation: "install",
          run,
          timeoutMs: this.flags.timeout,
        });
      }

      case "installed": {
        this.report("Installed the app. It had nothing to run.", "success");

        return outcome;
      }

      case "already-current": {
        this.report("The app is already installed.");

        return outcome;
      }

      case "not-installable": {
        const installed = await confirmInstalled(association, outcome);

        this.report("The app is already installed.");

        return installed;
      }

      default: {
        throw refusalError("install", outcome);
      }
    }
  }

  /**
   * Starts the installation with the plan, else with the plan of a new preview, else without one.
   * @returns The outcome, and whether it printed the plan of a new preview.
   */
  private async start(association: Association, planId: string | undefined) {
    const { client, extensionId } = association;

    if (planId) {
      return {
        outcome: await client.startInstallation({ extensionId, planId }),
        reportedPlan: false,
      };
    }

    const preview = await client.previewInstallation({ extensionId });

    switch (preview.kind) {
      case "planned": {
        this.reportPlan(preview.preview);

        return {
          outcome: await client.startInstallation({
            extensionId,
            planId: preview.preview.plan.id,
          }),
          reportedPlan: true,
        };
      }

      case "validated":
      case "no-plan": {
        return {
          outcome: await client.startInstallation({ extensionId }),
          reportedPlan: false,
        };
      }

      default: {
        return {
          outcome: preview satisfies InstallationStartOutcome,
          reportedPlan: false,
        };
      }
    }
  }
}
