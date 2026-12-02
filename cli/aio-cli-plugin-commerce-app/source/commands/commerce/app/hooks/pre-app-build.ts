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
  setNodeEnv,
  syncImsCredentials,
} from "@aio-commerce-sdk/scripting-utils/env";

import { BaseCommand } from "#base/command";
import { ExitCode } from "#base/error";
import { hookExtensionFlag } from "#base/flags";
import { projectChecks, reportChecks } from "#diagnostics/checks";
import { syncProject } from "#sync/run";

/** The extension point whose actions read the IMS credentials from legacy inputs. */
const EXTENSIBILITY_EXTENSION_POINT_ID = "commerce/extensibility/1";

export default class PreAppBuild extends BaseCommand<typeof PreAppBuild> {
  public static override hidden = true;

  public static override summary =
    "Prepare the project for App Builder's build. The pre-app-build hook runs it.";

  public static override description =
    "Runs sync for the extension point, then checks what sync can't fix and exits with 1 when a check fails. For commerce/extensibility/1 it also copies the workspace's OAuth Server-to-Server credential to the legacy AIO_COMMERCE_AUTH_IMS_* variables, and when the Admin UI has a view it sets NODE_ENV=production in .env.";

  public static override flags = { extension: hookExtensionFlag };

  public async run() {
    const root = this.projectRoot;
    const scope = this.flags.extension;
    const { log } = this.output;

    const { description, webpack } = await syncProject(root, {
      report: (message, level, options) => {
        log[level](message, options);
      },
      scope,
    });

    const extensions = description.extensions.filter(
      ({ extensionPointId }) =>
        scope === undefined || extensionPointId === scope,
    );

    if (scope !== undefined && extensions.length === 0) {
      log.warn(
        `app.commerce.config doesn't need the ${scope} extension point anymore. Remove it from app.config.yaml.`,
      );
    }

    if (scope === undefined || scope === EXTENSIBILITY_EXTENSION_POINT_ID) {
      await this.syncLegacyImsCredentials();
    }

    if (extensions.some(({ view }) => view.length > 0)) {
      await setNodeEnv("production", root);
    }

    const checks = await projectChecks(root, {
      description,
      scope,
      synced: true,
      webpack,
    });

    const problems = checks.filter(({ status }) => status !== "pass");

    reportChecks(problems, log);

    if (problems.some(({ status }) => status === "fail")) {
      this.exit(ExitCode.Failed);
    }
  }

  private async syncLegacyImsCredentials() {
    const { log } = this.output;

    log.info("Syncing IMS credentials...");

    log.warn(
      "Deprecated: if your actions use AIO_COMMERCE_AUTH_IMS_* inputs for OAuth Server-to-Server credentials, replace them with the `include-ims-credentials: true` action annotation. This hook still syncs legacy credentials for compatibility; that sync will be removed in a future major release.",
      { spacing: 0 },
    );

    await syncImsCredentials(this.projectRoot);
  }
}
