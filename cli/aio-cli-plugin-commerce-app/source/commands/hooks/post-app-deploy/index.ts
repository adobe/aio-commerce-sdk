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

import { value } from "@aio-cli-plugin-commerce/common/output/style";
import { getAioCliEnv } from "@aio-commerce-sdk/scripting-utils/aio/context";

import { NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { hookExtensionFlag } from "#lib/flags";
import { LifecycleCommand } from "#lib/lifecycle/command";
import { createLineProgress } from "#lib/lifecycle/progress";
import {
  describeRunInProgress,
  NOT_INSTALLED,
  toRefusalError,
  UPGRADE_CONFLICT,
} from "#lib/lifecycle/refusals";
import { describeRunEnd, followRun, OPERATIONS } from "#lib/lifecycle/run";
import { startWatcher } from "#lib/lifecycle/watcher";
import { readAppConfig } from "#lib/project";

import type { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import type { Plan } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/** The variable that skips the hook on stage. */
const SKIP_VARIABLE = "AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK";

export default class PostAppDeploy extends LifecycleCommand<
  typeof PostAppDeploy
> {
  public static override enableJsonFlag = false;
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
        `The post-app-deploy hook was skipped because ${value(SKIP_VARIABLE)} is set.`,
      );

      return;
    }

    const config = await readAppConfig(this.projectRoot);

    log.step("Checking the status of the app...");
    const association = await this.findAssociation();

    if (!association) {
      log.info(NOT_ASSOCIATED_MESSAGE);
      return;
    }

    log.step.tight("Checking if the app needs an upgrade...");
    const plan = await this.planUpgrade(association);

    if (!plan) {
      return;
    }

    if (config.metadata.upgradeMode === "manual") {
      log.success(
        `Upgrade detected. A plan has been created but will not be executed since ${value("metadata.upgradeMode")} is set to ${value("manual")}.`,
      );

      return;
    }

    log.success(
      `Upgrade detected. A plan has been created and execution will begin shortly since ${value("metadata.upgradeMode")} is set to ${value("auto")}.`,
    );

    if (plan.issues.some((issue) => !issue.blocking)) {
      log.warn(
        `In ${value("auto")} mode, all the non-blocking issues of the plan are acknowledged automatically.`,
      );
    }

    await this.upgrade(association, plan);
  }

  /**
   * Asks the app for an upgrade plan, and prints why there is none.
   *
   * @returns The plan, or `undefined` when the upgrade doesn't apply.
   */
  private async planUpgrade({ client, extensionId }: Association) {
    const { log } = this.output;
    const preview = await client.previewUpgrade({ extensionId });

    switch (preview.kind) {
      case "planned": {
        this.diagnostics.debug("Upgrade plan", preview.preview.plan);
        return preview.preview.plan;
      }

      case "in-progress": {
        log.info(describeRunInProgress(preview));
        return;
      }

      case "already-current": {
        log.info(OPERATIONS.upgrade.alreadyCurrent);
        return;
      }

      case "not-associated": {
        log.info(NOT_ASSOCIATED_MESSAGE);
        return;
      }

      case "not-installed": {
        log.info(NOT_INSTALLED);
        return;
      }

      case "upgrade-conflict": {
        log.info(UPGRADE_CONFLICT);
        return;
      }

      default: {
        throw toRefusalError("upgrade", preview);
      }
    }
  }

  /**
   * Starts the planned upgrade and follows it until it ends.
   *
   * @throws A {@link CommandError} If CAMS refuses the start or the run fails.
   */
  private async upgrade(association: Association, plan: Plan) {
    const { client, extensionId } = association;
    const { log } = this.output;
    const started = await client.startUpgrade({ extensionId, planId: plan.id });

    if (started.kind !== "started") {
      throw toRefusalError("upgrade", started);
    }

    log.info(`App upgrade started (run ${value(started.run.id)}).`);
    startWatcher("upgrade", started.run, this.diagnostics);

    const { run } = await followRun({
      association,
      operation: "upgrade",
      progress: createLineProgress("upgrade", (line) => {
        log.step.tight(line);
      }),
      run: started.run,
    });

    log.success(describeRunEnd("upgrade", run));
  }
}
