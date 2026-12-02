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

import { styleText } from "node:util";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import {
  CamsClientError,
  DEFAULT_MAX_CONSECUTIVE_FAILURES,
} from "@aio-commerce-sdk/cams-client";
import { getAioCliEnv } from "@aio-commerce-sdk/scripting-utils/aio/context";
import { Errors } from "@oclif/core";

import { readWorkspace } from "#aio/config";
import { BaseCommand } from "#base/command";
import { CommandError } from "#base/error";
import { hookExtensionFlag } from "#base/flags";
import { findAssociation, NOT_ASSOCIATED } from "#cams/association";
import {
  describeRun,
  followRun,
  REFUSALS,
  refusalError,
  startWatcher,
} from "#cams/lifecycle";
import { createLineProgress } from "#cams/progress";
import { runStatus, value } from "#output/style";
import { loadLibApp, readAppConfig } from "#project/lib-app";

import type { Plan, RunStatus } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#cams/association";

const SKIP_VARIABLE = "AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK";

const UPGRADE_MODE = value("metadata.upgradeMode");

/** The command that shows the run, as a `code` span. */
function statusCommand(runId: string) {
  return `\`aio commerce app upgrade status ${runId}\``;
}

/** The error of a run that ended `failed`, with its activation and reason. */
function upgradeFailedError(run: RunStatus) {
  const execution = run.activations?.execution;

  const activation = execution
    ? `, execution activation ${value(execution)}`
    : "";

  const reason = run.error?.message ?? run.error?.key ?? "No reason was given";

  return new CommandError({
    code: run.error ? { passthrough: run.error.key } : "run-failed",
    hint: `Check it later with ${statusCommand(run.id)}.`,
    message: `App upgrade ${runStatus("failed")} (run ${value(run.id)}${activation}): ${reason}`,
  });
}

/** The error of a run the hook stopped following because the service failed to answer it. */
function followFailedError(runId: string, error: unknown) {
  const run = `run ${value(runId)}`;

  const message =
    error instanceof CommandError &&
    error.cause instanceof CamsClientError &&
    error.cause.retryable
      ? `Stopped following the app upgrade (${run}): the service did not answer ${styleText("yellow", String(DEFAULT_MAX_CONSECUTIVE_FAILURES))} times in a row.`
      : `Could not read the status of the app upgrade (${run}): ${stringifyError(error)}.`;

  return new CommandError(
    {
      code: "upgrade-not-followed",
      hint: `Check it later with ${statusCommand(runId)}.`,
      message,
    },
    { cause: error },
  );
}

export default class PostAppDeploy extends BaseCommand<typeof PostAppDeploy> {
  public static override hidden = true;

  public static override summary =
    "Upgrade the app after App Builder deploys it. The post-app-deploy hook runs it.";

  public static override description =
    `Plans an upgrade of the installed app to the deployed version. When metadata.upgradeMode is auto, it starts the upgrade and follows it until it ends; when it is manual, the plan waits for \`aio commerce app upgrade\`. It does nothing when the app is not associated or installed, or already up to date. On stage, ${SKIP_VARIABLE} skips it.`;

  public static override flags = { extension: hookExtensionFlag };

  public async run() {
    const { log } = this.output;

    if (getAioCliEnv() === "stage" && process.env[SKIP_VARIABLE]) {
      log.warn(
        `The post-app-deploy hook was skipped because ${value(SKIP_VARIABLE)} is set.\n`,
      );

      return;
    }

    const libApp = loadLibApp(this.projectRoot);

    const { config } = await readAppConfig(libApp, this.projectRoot);

    // A blank line sets the hook's output apart from aio's deploy output.
    this.output.stdout.write("\n");

    log.step("Checking the status of the app...");

    const association = await findAssociation(readWorkspace());

    if (!association) {
      log.info(`${NOT_ASSOCIATED.message}\n`);

      return;
    }

    log.step.tight("Checking if the app needs an upgrade...");

    const plan = await this.planUpgrade(association);

    if (!plan) {
      return;
    }

    if (config.metadata.upgradeMode === "manual") {
      log.success(
        `Upgrade detected. A plan has been created but will not be executed since ${UPGRADE_MODE} is set to ${value("manual")}.\n`,
      );

      return;
    }

    log.success(
      `Upgrade detected. A plan has been created and execution will begin shortly since ${UPGRADE_MODE} is set to ${value("auto")}.\n`,
    );

    if (plan.issues.some((issue) => !issue.blocking)) {
      log.warn(
        `In ${value("auto")} mode, all the non-blocking issues of the plan are acknowledged automatically.`,
      );
    }

    await this.upgrade(association, plan);
  }

  /** @returns The plan, or `undefined` when the upgrade doesn't apply. */
  private async planUpgrade({ client, extensionId }: Association) {
    const preview = await client.previewUpgrade({ extensionId });

    switch (preview.kind) {
      case "planned": {
        this.logger.debug("Upgrade plan", preview.preview.plan);

        return preview.preview.plan;
      }

      case "in-progress": {
        this.output.log.info(
          `${REFUSALS[preview.kind]("upgrade", preview).message}\n`,
        );

        return;
      }

      case "already-current":
      case "not-associated":
      case "not-installed":
      case "upgrade-conflict": {
        this.output.log.info(`${REFUSALS[preview.kind]("upgrade").message}\n`);

        return;
      }

      default: {
        throw refusalError("upgrade", preview);
      }
    }
  }

  private async upgrade(association: Association, plan: Plan) {
    const { client, extensionId } = association;

    const { log } = this.output;

    const started = await client.startUpgrade({ extensionId, planId: plan.id });

    if (started.kind !== "started") {
      throw refusalError("upgrade", started);
    }

    log.info(`App upgrade started (run ${value(started.run.id)}).`);

    const watcherLog = startWatcher("upgrade", started.run.id);

    if (watcherLog) {
      this.logger.debug(`The watcher logs to ${watcherLog}`);
    }

    let run: RunStatus;

    try {
      ({ run } = await followRun({
        association,
        operation: "upgrade",
        output: this.output,
        progress: createLineProgress(
          (current) => describeRun("upgrade", current),
          (line) => {
            log.step.tight(line);
          },
        ),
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
      `App upgrade ${runStatus("succeeded", "completed")}.${version ? ` The app is now at version ${value(version)}.` : ""}\n`,
    );
  }
}
