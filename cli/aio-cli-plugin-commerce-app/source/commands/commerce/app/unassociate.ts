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

import { isRunFinished } from "@aio-commerce-sdk/cams-client";
import { Args, Flags } from "@oclif/core";

import { associatedInstanceFlag } from "#aio/instance";
import { NOT_ASSOCIATED_MESSAGE } from "#cams/association";
import {
  adoptRunInProgress,
  describeRun,
  refusalError,
  removeAssociation,
  runFailedError,
  startWatcher,
} from "#cams/lifecycle";
import { followFlags, LifecycleCommand } from "#cams/lifecycle-commands";
import { confirmStep } from "#output/prompts";
import { value } from "#output/style";

import type { RunStatus } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";

const AGAIN_HINT =
  "Run `aio commerce app unassociate` again to keep following the run and remove the association.";

export default class Unassociate extends LifecycleCommand<typeof Unassociate> {
  public static override summary =
    "Uninstall the app from its associated instance and remove the association.";

  public static override description =
    "Starts the uninstallation with PLAN-ID, else with the plan that a new preview returns, or without a plan when the app needs none. It follows the run and removes the association once the run succeeds. With --no-follow, a background process does both after the command ends. Running the command again finishes an unassociation that stopped halfway. Exits with 0 when the workspace is not associated.";

  public static override args = {
    "plan-id": Args.string({
      description:
        "The plan to start, as `aio commerce app unassociate preview` returned it.",
    }),
  };

  public static override flags = {
    follow: {
      ...followFlags.follow,
      allowNo: true,
      default: true,
      description:
        "Follow the run and remove the association when it succeeds. With --no-follow, a background process does it.",
    },
    instance: associatedInstanceFlag,
    timeout: followFlags.timeout,
    yes: Flags.boolean({
      char: "y",
      description: "Confirm the uninstallation without asking.",
    }),
  };

  public async run() {
    const association = await this.readAssociation("uninstall", this.flags);

    if (!association) {
      return { kind: "already-unassociated" as const };
    }

    const { extensionId, instance } = association;
    await confirmStep({
      hint: "Check the uninstallation with `aio commerce app unassociate preview`, then add -y to confirm it.",
      jsonEnabled: this.jsonEnabled(),
      message: `Uninstall the app from ${instance.baseUrl} (org ${value(association.orgId)}) and remove the association ${value(extensionId)}?`,
      output: this.output,
      yes: this.flags.yes,
    });

    const started = await this.uninstall(association);
    const watcherLog = started && startWatcher("uninstall", started.run);

    if (started && !isRunFinished(started.run) && !this.flags.follow) {
      const state = describeRun("uninstall", started.run);
      this.report(
        watcherLog === undefined
          ? `${state}\nNothing removes the association in the background. ${AGAIN_HINT}`
          : `${state}\nA background process removes the association once it succeeds. Its log is ${watcherLog}.`,
      );

      return { ...started, watcherLog };
    }

    const run = started && (await this.follow(association, started.run));
    const removed = await removeAssociation(association);

    this.report(
      removed.kind === "unassociated"
        ? `Removed the association with ${instance.baseUrl}.`
        : NOT_ASSOCIATED_MESSAGE,
      this.output.log.success,
    );

    return { ...removed, extensionId, run };
  }

  /**
   * Starts the uninstallation, or finds the one in progress.
   *
   * @param association - The association whose app to uninstall.
   * @returns How the run began and the run, or `undefined` when there was nothing to run.
   * @throws A {@link CommandError} If CAMS refused the uninstallation.
   */
  private async uninstall(association: Association) {
    const outcome = await this.start(association);

    switch (outcome.kind) {
      case "started": {
        return outcome;
      }

      case "in-progress": {
        return {
          kind: outcome.kind,
          run: await adoptRunInProgress(association, "uninstall", outcome),
        };
      }

      case "uninstalled":
      case "not-installed":
      case "not-associated": {
        return;
      }

      default: {
        throw refusalError("uninstall", outcome);
      }
    }
  }

  /**
   * Starts the uninstallation with PLAN-ID, else with the plan of a new preview, which it prints,
   * else without a plan.
   *
   * @param association - The association whose app to uninstall.
   * @returns The start's outcome, or the preview's refusal.
   */
  private async start({ client, extensionId }: Association) {
    let planId = this.args["plan-id"];

    if (planId === undefined) {
      const preview = await client.previewUninstallation({ extensionId });

      if (preview.kind === "planned") {
        this.reportPlan(preview.preview);
        planId = preview.preview.plan.id;
      } else if (preview.kind !== "no-plan") {
        return preview;
      }
    }

    const outcome = await client.startUninstallation({ extensionId, planId });

    // The app needs no plan to uninstall after all.
    if (planId !== undefined && outcome.kind === "nothing-to-uninstall") {
      return await client.startUninstallation({ extensionId });
    }

    return outcome;
  }

  /**
   * Follows the run until it ends, and exits with 4 when the timeout passes first.
   *
   * @throws A {@link CommandError} If the run failed.
   */
  private async follow(association: Association, started: RunStatus) {
    const { run, timedOut } = await this.followWithProgress(
      association,
      "uninstall",
      started,
      this.flags.timeout,
    );

    if (timedOut) {
      this.exitNotReady(
        { kind: run.status, run },
        `${describeRun("uninstall", run)} The timeout passed before it ended, so the association is still there.`,
        AGAIN_HINT,
      );
    }

    if (run.status === "failed") {
      throw runFailedError("uninstall", run);
    }

    return run;
  }
}
