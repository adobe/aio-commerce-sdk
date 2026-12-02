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

import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { log } from "@clack/prompts";
import { Errors } from "@oclif/core";

import { readWorkspace } from "#aio/config";
import { CommandError } from "#base/error";
import { hookExtensionFlag } from "#base/flags";
import { hasText } from "#base/text";
import { findAssociation } from "#cams/association";
import {
  followRun,
  LifecycleCommand,
  refusalError,
  startWatcher,
} from "#cams/lifecycle";
import { style } from "#output/style";
import { loadLibApp, readAppConfig } from "#project/lib-app";

import type { Plan, RunStatus } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";
import type { RunProgress } from "#cams/progress";

/** Why the hook doesn't upgrade, when the service refuses to plan an upgrade for a reason that isn't a failure. */
const NOT_ASSOCIATED_MESSAGE =
  "The app is not associated with a Commerce instance. Nothing to upgrade.";

const SKIP_MESSAGES = new Map([
  ["already-current", "The app is already up to date."],
  ["in-progress", "An upgrade is already in progress."],
  ["not-associated", NOT_ASSOCIATED_MESSAGE],
  [
    "not-installed",
    "The app is not installed on the Commerce instance. Nothing to upgrade.",
  ],
  [
    "upgrade-conflict",
    "Another upgrade of this app is in progress or an automatic upgrade is pending. Try again in a few minutes.",
  ],
]);

const SKIP_VARIABLE = "AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK";
const MAX_CONSECUTIVE_FAILURES = 10;

const UPGRADE_MODE = style("cyan", "metadata.upgradeMode");

/** The command that shows the run, highlighted. */
function statusCommand(runId: string) {
  return style(
    "yellow",
    `aio commerce app upgrade status ${style("cyan", runId)}`,
  );
}

/** Prints the status of the run each time it changes, and each poll that is tried again. */
function upgradeProgress() {
  let previous: RunStatus["status"] | undefined;

  return {
    retry: (error) => {
      log.warn(`${error.message}. Trying again.`);
    },
    update: (run) => {
      const settled = run.status === "succeeded" || run.status === "failed";

      if (!settled && run.status !== previous) {
        previous = run.status;

        log.step(`App upgrade is ${style("yellow", run.status)}.`);
      }
    },
  } satisfies RunProgress;
}

/** The error of a run that ended `failed`, with its activation and reason. */
function upgradeFailedError(run: RunStatus) {
  const execution = run.activations?.execution;

  const activation = hasText(execution)
    ? `, execution activation ${style("cyan", execution)}`
    : "";

  const reason = run.error?.message ?? run.error?.key ?? "No reason was given";

  return new CommandError({
    code: run.error?.key ?? "run-failed",
    hint: `Check it later with ${statusCommand(run.id)}.`,
    message: `App upgrade ${style("redBright", "failed")} (run ${style("cyan", run.id)}${activation}): ${reason}`,
  });
}

/** The error of a run the hook stopped following because the service failed to answer it. */
function followFailedError(runId: string, error: unknown) {
  const run = `run ${style("cyan", runId)}`;

  const message =
    error instanceof CamsClientError && error.retryable
      ? `Stopped following the app upgrade (${run}): the service did not answer ${style("yellow", String(MAX_CONSECUTIVE_FAILURES))} times in a row.`
      : `Could not read the status of the app upgrade (${run}): ${error instanceof Error ? error.message : String(error)}.`;

  return new CommandError(
    {
      code: "upgrade-not-followed",
      hint: `Check it later with ${statusCommand(runId)}.`,
      message,
    },
    { cause: error },
  );
}

export default class PostAppDeploy extends LifecycleCommand<
  typeof PostAppDeploy
> {
  public static override hidden = true;

  public static override summary =
    "Upgrade the app after App Builder deploys it. The post-app-deploy hook runs it.";

  public static override description =
    `Plans an upgrade of the installed app to the deployed version. When metadata.upgradeMode is auto, it starts the upgrade and follows it until it ends; when it is manual, the plan waits for \`aio commerce app upgrade\`. It does nothing when the app is not associated or installed, or already up to date. On stage, ${SKIP_VARIABLE} skips it.`;

  public static override flags = { extension: hookExtensionFlag };

  public async run() {
    if (
      process.env.AIO_CLI_ENV === "stage" &&
      hasText(process.env[SKIP_VARIABLE])
    ) {
      log.warn(
        `The post-app-deploy hook was skipped because ${style("cyan", SKIP_VARIABLE)} is set.\n`,
      );

      return;
    }

    const libApp = loadLibApp(this.projectRoot);

    const { config } = await readAppConfig(libApp, this.projectRoot);

    // A blank line sets the hook's output apart from aio's deploy output.
    process.stdout.write("\n");

    log.step("Checking the status of the app...");

    const association = await findAssociation(readWorkspace());

    if (!association) {
      log.info(`${NOT_ASSOCIATED_MESSAGE}\n`);

      return;
    }

    log.step("Checking if the app needs an upgrade...");

    const plan = await this.planUpgrade(association);

    if (!plan) {
      return;
    }

    if (config.metadata.upgradeMode === "manual") {
      log.success(
        `Upgrade detected. A plan has been created but will not be executed since ${UPGRADE_MODE} is set to ${style("cyan", "manual")}.\n`,
      );

      return;
    }

    log.success(
      `Upgrade detected. A plan has been created and execution will begin shortly since ${UPGRADE_MODE} is set to ${style("cyan", "auto")}.\n`,
    );

    if (plan.issues.some((issue) => !issue.blocking)) {
      log.warn(
        `In ${style("cyan", "auto")} mode, all the non-blocking issues of the plan are acknowledged automatically.`,
      );
    }

    await this.upgrade(association, plan);
  }

  /** @returns The plan, or `undefined` when the upgrade doesn't apply. */
  private async planUpgrade({ client, extensionId }: Association) {
    const preview = await client.previewUpgrade({ extensionId });

    if (preview.kind === "planned") {
      this.logger.debug("Upgrade plan", preview.preview.plan);

      return preview.preview.plan;
    }

    const skip = SKIP_MESSAGES.get(preview.kind);

    if (skip === undefined) {
      throw refusalError("upgrade", preview);
    }

    log.info(`${skip}\n`);
  }

  private async upgrade(association: Association, plan: Plan) {
    const { client, extensionId } = association;

    const started = await client.startUpgrade({ extensionId, planId: plan.id });

    if (started.kind !== "started") {
      throw refusalError("upgrade", started);
    }

    log.info(`App upgrade started (run ${style("cyan", started.run.id)}).`);

    const watcherLog = startWatcher("upgrade", started.run.id);

    if (hasText(watcherLog)) {
      this.logger.debug(`The watcher logs to ${watcherLog}`);
    }

    let run: RunStatus;

    try {
      ({ run } = await followRun({
        association,
        maxConsecutiveFailures: MAX_CONSECUTIVE_FAILURES,
        operation: "upgrade",
        progress: upgradeProgress(),
        run: started.run,
      }));
    } catch (error) {
      if (error instanceof Errors.ExitError) {
        throw error;
      }

      throw followFailedError(started.run.id, error);
    }

    if (run.status !== "succeeded") {
      throw upgradeFailedError(run);
    }

    const version = run.result?.appVersion;

    log.success(
      `App upgrade ${style("greenBright", "completed")}.${hasText(version) ? ` The app is now at version ${style("cyan", version)}.` : ""}\n`,
    );
  }
}
