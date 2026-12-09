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

import {
  DEFAULT_FOLLOW_TIMEOUT_MS,
  getCliEnv,
} from "@adobe/aio-cli-lib-commerce";
import { emphasize } from "@adobe/aio-cli-lib-commerce/output";

import { NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { hookExtensionPointFlag } from "#lib/flags";
import { LifecycleCommand } from "#lib/lifecycle/command";
import { describePlanVersions } from "#lib/lifecycle/plan";
import {
  describeRunInProgress,
  NOT_INSTALLED,
  toRefusalError,
  UPGRADE_CONFLICT,
} from "#lib/lifecycle/refusals";
import { describeRunEnd, statusCommand } from "#lib/lifecycle/run";
import { loadLibApp, readAppConfig } from "#lib/project";

import type { CommandError } from "@adobe/aio-cli-lib-commerce";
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
    "Upgrade the app after App Builder deploys it, from the post-app-deploy hook";

  public static override description =
    `Plans an upgrade of the installed app to the deployed version. When metadata.upgradeMode is auto, it starts the upgrade and follows it until it ends; when it is manual, the plan waits for aio commerce app upgrade. It does nothing when the app is not associated or installed, or already up to date. On stage, ${SKIP_VARIABLE} skips it.`;

  public static override flags = { "extension-point": hookExtensionPointFlag };

  protected override readonly project = "required";

  public async run() {
    const { log } = this.output;

    if (getCliEnv() === "stage" && process.env[SKIP_VARIABLE]) {
      log.warn.tight(
        `The post-app-deploy hook was skipped because ${SKIP_VARIABLE} is set.`,
      );

      return;
    }

    // An older lib-app leaves metadata.upgradeMode unset, which the hook would read as auto.
    await loadLibApp(this.projectRoot);
    const config = await readAppConfig(this.projectRoot);

    const association = await this.findAssociation({ printContext: false });

    if (!association) {
      this.reportNotAssociated();
      return;
    }

    const plan = await this.planUpgrade(association);

    if (!plan) {
      return;
    }

    const versions = describePlanVersions(plan, emphasize);
    const upgrade = `The app needs an upgrade to the deployed version${versions ? ` (${versions})` : ""}.`;

    if (config.metadata.upgradeMode === "manual") {
      log.info.tight(
        `${upgrade} metadata.upgradeMode is manual, so the hook doesn't start it.`,
      );

      this.output.next({
        command: ["aio", "commerce", "app", "upgrade", "preview"],
        label: "Review the upgrade",
      });
      this.output.next({
        command: ["aio", "commerce", "app", "upgrade"],
        label: "Then start it",
      });

      return;
    }

    log.info.tight(
      `${upgrade} metadata.upgradeMode is auto, so the hook starts plan ${emphasize(plan.id)} now.`,
    );

    if (plan.issues.some((issue) => !issue.blocking)) {
      log.warn.tight(
        "In auto mode, all the non-blocking issues of the plan are acknowledged automatically.",
      );
    }

    await this.upgrade(association, plan);
  }

  /** Says that the workspace is not associated, and how to associate it. */
  private reportNotAssociated() {
    this.output.log.info.tight(NOT_ASSOCIATED_MESSAGE);
    this.output.next({
      command: ["aio", "commerce", "app", "associate"],
      label:
        "To associate it with a Commerce instance, use the App Management UI or run",
    });
  }

  /**
   * Asks the app for an upgrade plan, and prints the instance and why there is none. It prints
   * nothing when the app is already at the deployed version.
   *
   * @returns The plan, or `undefined` when the upgrade doesn't apply.
   */
  private async planUpgrade({
    client,
    extensionId,
    instance,
    instanceName,
    appArgs,
  }: Association & { instanceName?: string }) {
    const { log } = this.output;
    const preview = await this.output.spinner(
      "Checking for an upgrade",
      async () => await client.previewUpgrade({ extensionId }),
    );

    if (preview.kind === "already-current") {
      return;
    }

    this.printContext({
      baseUrl: instance.baseUrl,
      name: instanceName,
      source: "association",
    });

    switch (preview.kind) {
      case "planned": {
        this.diagnostics.debug("Upgrade plan", preview.preview.plan);
        return preview.preview.plan;
      }

      case "in-progress": {
        log.info.tight(describeRunInProgress(preview));
        return;
      }

      case "not-associated": {
        this.reportNotAssociated();
        return;
      }

      case "not-installed": {
        log.info.tight(NOT_INSTALLED);
        this.output.next({
          command: ["aio", "commerce", "app", "install"],
          label: "To install it, use the App Management UI or run",
        });
        return;
      }

      case "upgrade-conflict": {
        log.info.tight(UPGRADE_CONFLICT);
        return;
      }

      default: {
        throw toRefusalError("upgrade", preview, appArgs);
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
    const started = await this.output.spinner(
      "Starting the upgrade",
      async () => await client.startUpgrade({ extensionId, planId: plan.id }),
    );

    if (started.kind !== "started") {
      throw toRefusalError("upgrade", started, association.appArgs);
    }

    log.info.tight(`App upgrade started (run ${emphasize(started.run.id)}).`);
    const watcherLog = this.startWatcher(association, "upgrade", started.run);

    const { state, timedOut } = await this.followRun(
      association,
      "upgrade",
      started.run,
      {
        resume: [
          ...statusCommand("upgrade", started.run.id, association.appArgs),
          "--follow",
        ],
        // In CI no watcher can take the run over, so the hook follows it to the end there.
        timeoutMs:
          watcherLog === undefined ? undefined : DEFAULT_FOLLOW_TIMEOUT_MS,
        watcherLog,
      },
    );

    // Core already said that following stopped, where the watcher logs and how to continue.
    if (!timedOut) {
      log.success.tight(describeRunEnd("upgrade", state));
    }
  }
}
