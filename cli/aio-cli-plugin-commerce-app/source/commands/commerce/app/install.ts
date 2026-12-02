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

import { associatedInstanceFlag } from "#aio/instance";
import { requireAssociation } from "#cams/association";
import { adoptRunInProgress, REFUSALS, refusalError } from "#cams/lifecycle";
import { followFlags, LifecycleCommand } from "#cams/lifecycle-commands";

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
    const association = await requireAssociation(this.flags);

    let { afterPlan, outcome } = await this.startWithPlan(
      association,
      "install",
      this.args["plan-id"],
    );

    if (outcome.kind === "validated" || outcome.kind === "no-plan") {
      outcome = await association.client.startInstallation({
        extensionId: association.extensionId,
      });
    }

    switch (outcome.kind) {
      case "started":
      case "in-progress": {
        const run =
          outcome.kind === "started"
            ? outcome.run
            : await adoptRunInProgress(association, "install", outcome);

        return await this.settleStartedRun({
          afterPlan,
          association,
          follow: this.flags.follow,
          kind: outcome.kind,
          operation: "install",
          run,
          timeoutMs: this.flags.timeout,
        });
      }

      case "installed": {
        this.report(
          "Installed the app. It had nothing to run.",
          this.output.log.success,
        );

        return outcome;
      }

      case "already-current": {
        this.report(REFUSALS[outcome.kind]("install").message);

        return outcome;
      }

      case "not-installable": {
        return await this.reportInstalled(association, outcome);
      }

      default: {
        throw refusalError("install", outcome);
      }
    }
  }
}
