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

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { formatCommand } from "@adobe/aio-cli-lib-commerce/output";
import { isRunFinished } from "@aio-commerce-sdk/cams-client";

import { NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { toCommandError } from "#lib/command";
import { appFlags, associatedInstanceFlag } from "#lib/flags";
import {
  LifecycleCommand,
  OUTCOMES,
  removeAssociation,
} from "#lib/lifecycle/command";
import { createPlanFlag, createStartStep } from "#lib/lifecycle/plan";
import { adoptRunInProgress, toRefusalError } from "#lib/lifecycle/refusals";
import { operationCommand, statusCommand } from "#lib/lifecycle/run";

import type { RunStatus } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/**
 * The command that finishes an unassociation that stopped halfway, as its words.
 *
 * @param association - The association to remove.
 */
function againCommand({ appArgs }: Association) {
  return operationCommand("uninstall", ["--yes"], appArgs);
}

export default class Unassociate extends LifecycleCommand<typeof Unassociate> {
  public static override summary =
    "Uninstall the app from its associated instance and remove the association";

  public static override description =
    "The Commerce App Management Service makes an uninstallation plan, and the command shows it and asks before it starts it. When the app needs no plan, it uninstalls without one. It follows the run and removes the association once the run succeeds, then clears the instance from the app project's .aio. Without a terminal, pass --yes, or --plan with a plan from aio commerce app unassociate preview. Running the command again finishes an unassociation that stopped halfway. Exits with 0 when the workspace is not associated.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --plan <PLAN_ID>",
    "<%= config.bin %> <%= command.id %> --yes --timeout 20m",
  ];

  public static override usage =
    "<%= command.id %> [--plan <id>] [-y] [-i <instance>] [--workspace <id> | --extension <id>] [--json] [--no-follow] [--timeout <duration>]";

  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.followByDefault,
    follow: {
      ...commerceFlags.followByDefault.follow,
      description:
        "On by default. Follow the run and remove the association when it succeeds. With --no-follow, a background process does it.",
    },
    ...appFlags,
    instance: associatedInstanceFlag,
    plan: createPlanFlag("uninstall"),
    ...commerceFlags.yes,
  };

  public async run() {
    const association = await this.findAssociation({
      ...this.flags,
      clearsAio: true,
    });

    if (!association) {
      const workspace = await this.findWorkspace(this.flags);

      await this.clearAio();
      this.logNotAssociated(this.flags);
      return {
        outcome: OUTCOMES["already-unassociated"],
        target: {
          instance: null,
          org: workspace?.orgId,
          workspace: workspace && {
            id: workspace.workspaceId,
            name: workspace.workspaceName,
          },
        },
      };
    }

    this.requireNamedApp(this.flags);

    return {
      ...(await this.unassociate(association)),
      target: association.target,
    };
  }

  /**
   * Uninstalls the app, follows the run unless `--no-follow`, then removes the association and
   * clears the instance from `.aio`.
   *
   * @param association - The association to remove.
   *
   * @throws A {@link CommandError} If CAMS refused the uninstallation, the run failed, or the
   * association could not be removed.
   */
  private async unassociate(association: Association) {
    const { log } = this.output;
    const { extensionId, instance } = association;
    const started = await this.uninstall(association);
    let run: RunStatus | undefined;

    if (started) {
      const watcherLog = this.startWatcher(
        association,
        "uninstall",
        started.run,
      );

      if (!(isRunFinished(started.run) || this.flags.follow)) {
        log.info(
          watcherLog === undefined
            ? `Nothing removes the association in the background. Run \`${formatCommand(againCommand(association))}\` again to keep following the run and remove the association.`
            : `A background process removes the association once the run succeeds. Its log is ${watcherLog}.`,
        );
        this.output.receipt(started.run.id, [
          ["Run", started.run.id],
          ["Status", started.run.status],
        ]);

        return {
          outcome: OUTCOMES[started.kind],
          run: started.run,
          watcherLog,
        };
      }

      const { state, timedOut } = await this.followRun(
        association,
        "uninstall",
        started.run,
        {
          // The watcher removes the association, so only a command without one runs again.
          resume:
            watcherLog === undefined
              ? againCommand(association)
              : [
                  ...statusCommand(
                    "uninstall",
                    started.run.id,
                    association.appArgs,
                  ),
                  "--follow",
                ],
          watcherLog,
        },
      );

      if (timedOut) {
        return {
          outcome: OUTCOMES[started.kind],
          run: state,
          timedOut,
          watcherLog,
        };
      }

      run = state;
    }

    const removed = await this.output
      .spinner(
        "Removing the association",
        async () => await removeAssociation(association),
      )
      .catch((error: unknown) => {
        const cause = toCommandError(error, instance.env);
        throw new CommandError(
          {
            code: "association-not-removed",
            details: {
              extensionId,
              runId: run?.id,
              service: cause.details?.service,
            },
            message: `The app is uninstalled from ${this.nameInstance(instance)}, but the association ${extensionId} is still there.`,
            next: [
              {
                command: againCommand(association),
                label: "Remove it, which is safe to run again",
              },
            ],
            rows: [["Reason", cause.message]],
          },
          { cause: error },
        );
      });

    await this.clearAio();
    log.success(
      removed.kind === "unassociated"
        ? `Uninstalled the app from ${this.nameInstance(instance)} and removed the association ${extensionId}.`
        : NOT_ASSOCIATED_MESSAGE,
    );

    if (run) {
      this.output.receipt(run.id, [
        ["Run", run.id],
        ["Status", run.status],
      ]);
    }

    return {
      appCleanup: removed.appCleanup,
      extensionId,
      outcome: OUTCOMES[removed.kind],
      run,
    };
  }

  /**
   * Starts the uninstallation, or finds the one in progress.
   *
   * @param association - The association whose app to uninstall.
   *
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
          run: await this.output.spinner(
            "Reading the uninstallation in progress",
            async () =>
              await adoptRunInProgress(association, "uninstall", outcome),
          ),
        };
      }

      case "uninstalled":
      case "not-installed":
      case "not-associated": {
        return;
      }

      default: {
        throw toRefusalError("uninstall", outcome, association.appArgs);
      }
    }
  }

  /**
   * Starts the uninstallation with `--plan`, else with the plan of a new preview, which it prints
   * and confirms, else without a plan.
   *
   * @param association - The association whose app to uninstall.
   *
   * @returns The start's outcome, or the preview's refusal.
   * @throws A {@link CommandError} If there is no terminal to confirm in and neither `--yes` nor
   * `--plan` is given, before the preview stores a plan, or the user declines.
   */
  private async start(association: Association) {
    const { client, extensionId } = association;
    let planId = this.flags.plan;

    if (planId === undefined) {
      const step = {
        ...createStartStep(
          "uninstall",
          association,
          this.nameInstance(association.instance),
        ),
        effects: [`It then removes the association ${extensionId}.`],
      };

      // A preview stores a plan, so a command that can't ask refuses before it.
      if (!this.input.interactive) {
        await this.confirm(step);
      }

      const preview = await this.output.spinner(
        "Planning the uninstallation",
        async () => await client.previewUninstallation({ extensionId }),
      );

      if (preview.kind === "planned") {
        planId = this.reportPlan("uninstall", preview.preview);
      } else if (preview.kind === "no-plan") {
        this.output.log.info("The app has no uninstallation plan.");
      } else {
        return preview;
      }

      await this.confirm(step);
    }

    return await this.output.spinner(
      "Starting the uninstallation",
      async () => {
        const outcome = await client.startUninstallation({
          extensionId,
          planId,
        });

        // CAMS answers `nothing-to-uninstall` to a plan when the app needs a start without one.
        return planId !== undefined && outcome.kind === "nothing-to-uninstall"
          ? await client.startUninstallation({ extensionId })
          : outcome;
      },
    );
  }

  /** Clears the instance from the app project's `.aio`, which only a project has. */
  private async clearAio() {
    if (this.inProject) {
      await this.bindInstance(null);
    }
  }
}
