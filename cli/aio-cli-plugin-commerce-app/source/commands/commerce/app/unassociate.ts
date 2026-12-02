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

import { readWorkspace } from "#aio/config";
import { associatedInstanceFlag } from "#aio/instance";
import { NOT_ASSOCIATED } from "#cams/association";
import {
  adoptRunInProgress,
  createProgress,
  describeRun,
  followRun,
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
      message: `Uninstall the app from ${instance.baseUrl} (org ${value(readWorkspace().orgId)}) and remove the association ${value(extensionId)}?`,
      output: this.output,
      yes: this.flags.yes,
    });

    const started = await this.uninstall(association, this.args["plan-id"]);

    if (started && !isRunFinished(started.run)) {
      const watcherLog = startWatcher("uninstall", started.run.id);

      if (!this.flags.follow) {
        return this.reportLeftToWatcher(started, watcherLog);
      }
    }

    const run = started && (await this.follow(association, started.run));

    const removed = await removeAssociation(association);

    this.report(
      removed.kind === "unassociated"
        ? `Removed the association with ${instance.baseUrl}.`
        : NOT_ASSOCIATED.message,
      this.output.log.success,
    );

    return { ...removed, extensionId, run };
  }

  /**
   * Starts the uninstallation, or finds the one in progress.
   * @returns How the run began and the run, or `undefined` when there was nothing to run.
   * @throws A {@link CommandError} If CAMS refused the uninstallation.
   */
  private async uninstall(
    association: Association,
    planId: string | undefined,
  ) {
    let { outcome } = await this.startWithPlan(
      association,
      "uninstall",
      planId,
    );

    if (outcome.kind === "no-plan" || outcome.kind === "nothing-to-uninstall") {
      outcome = await association.client.startUninstallation({
        extensionId: association.extensionId,
      });
    }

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
   * Follows the run until it ends.
   * @throws A {@link CommandError} If the run failed.
   */
  private async follow(association: Association, started: RunStatus) {
    const { run, timedOut } = isRunFinished(started)
      ? { run: started, timedOut: false }
      : await followRun({
          association,
          operation: "uninstall",
          output: this.output,
          progress: this.jsonEnabled()
            ? undefined
            : createProgress("uninstall", this.output),
          run: started,
          timeoutMs: this.flags.timeout,
        });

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

  private reportLeftToWatcher(
    started: { kind: "started" | "in-progress"; run: RunStatus },
    watcherLog: string | undefined,
  ) {
    this.report(
      watcherLog
        ? `${describeRun("uninstall", started.run)}\nA background process removes the association once it succeeds. Its log is ${watcherLog}.`
        : `${describeRun("uninstall", started.run)}\nNothing removes the association in the background. ${AGAIN_HINT}`,
    );

    return watcherLog ? { ...started, watcherLog } : started;
  }
}
