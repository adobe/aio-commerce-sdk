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

import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import { writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";

import {
  findImsInputActions,
  IMS_INPUT_PREFIX,
  syncImsCredentials,
} from "#lib/aio/ims-credentials";
import { GROUPS, labelChecks } from "#lib/checks/common";
import { checkActionReferences } from "#lib/checks/references";
import { BaseCommand } from "#lib/command";
import { APP_CONFIG_PATH } from "#lib/files";
import { hookExtensionPointFlag } from "#lib/flags";
import { describeProject } from "#lib/project";
import { syncProject } from "#lib/sync/reconcile";

import type { ExtensionNeeds } from "@adobe/aio-commerce-lib-app/project";

/** The extension point whose actions read the IMS credentials from legacy inputs. */
const EXTENSIBILITY_EXTENSION_POINT_ID = "commerce/extensibility/1";

export default class PreAppBuild extends BaseCommand<typeof PreAppBuild> {
  public static override hidden = true;
  public static override summary =
    "Prepare the app project for App Builder's build, from the pre-app-build hook";

  public static override description =
    "Runs sync for the extension point, then checks what sync can't fix and exits with 1 when a check fails. For commerce/extensibility/1 it also copies the workspace's OAuth Server-to-Server credential to the legacy AIO_COMMERCE_AUTH_IMS_* variables and warns about the actions that still have one of those inputs, and when the Admin UI has a view it sets NODE_ENV=production in .env.";

  public static override flags = { "extension-point": hookExtensionPointFlag };

  public async run() {
    const root = this.projectRoot;
    const scope = this.flags["extension-point"];
    const { log } = this.output;
    const description = await describeProject(root);
    const synced = await syncProject(root, description, {
      diagnostics: this.diagnostics,
      output: this.output,
      scope,
    });

    const inScope = ({ extensionPointId }: { extensionPointId: string }) =>
      scope === undefined || extensionPointId === scope;
    const extensions = description.extensions.filter(inScope);

    if (scope !== undefined && extensions.length === 0) {
      log.warn.tight(
        `app.commerce.config doesn't need the ${scope} extension point anymore. Remove it from ${APP_CONFIG_PATH}.`,
      );
    }

    if (scope === undefined || scope === EXTENSIBILITY_EXTENSION_POINT_ID) {
      await this.syncLegacyImsCredentials(extensions);
    }

    if (extensions.some(({ view }) => view.length > 0)) {
      await writeDotEnv(root, { NODE_ENV: "production" });
    }

    const actionReferences = description.actionReferences.filter(inScope);
    const references = await checkActionReferences(root, actionReferences);

    if (references.status !== "passed") {
      this.output.checks(labelChecks(GROUPS.local, [references]));
      this.failWith();
    }

    const changed =
      synced.changes.length + (synced.variables.length > 0 ? 1 : 0);
    const checked = actionReferences.length;
    const parts = [
      changed === 0
        ? "Files up to date"
        : `Updated ${changed} ${changed === 1 ? "file" : "files"}`,
      ...(checked === 0
        ? []
        : [`${checked} ${checked === 1 ? "check" : "checks"} passed`]),
    ];

    log.success.tight(
      scope === undefined ? parts.join(", ") : `${scope}: ${parts.join(", ")}`,
    );
  }

  /**
   * Copies the workspace's OAuth Server-to-Server credential to the legacy
   * `AIO_COMMERCE_AUTH_IMS_*` variables in `.env`.
   * Then it warns about the actions of the extension points that still have one of those inputs,
   * naming each one, with the fix for the actions lib-app generates and for the others.
   *
   * @param extensions - The extension points whose `ext.config.yaml` to read.
   */
  private async syncLegacyImsCredentials(extensions: ExtensionNeeds[]) {
    await syncImsCredentials(this.projectRoot);

    const { generated, own } = await findImsInputActions(
      this.projectRoot,
      extensions,
    );
    const actions = [...generated, ...own];

    if (actions.length === 0) {
      return;
    }

    this.output.log.warn.tight(
      [
        `${actions.length} ${actions.length === 1 ? "action reads" : "actions read"} the deprecated ${IMS_INPUT_PREFIX}* inputs, which a future major release stops filling:`,
        formatList(actions),
        ...(own.length > 0
          ? [
              "Give your own actions the include-ims-credentials: true annotation instead of these inputs.",
            ]
          : []),
      ].join("\n"),
    );

    if (generated.length > 0) {
      this.output.next({
        command: ["aio", "commerce", "app", "migrate"],
        label: "Remove the inputs from the actions lib-app generates",
      });
    }
  }
}
