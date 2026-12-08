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
import { ProjectDraft, writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";
import { isMap } from "yaml";

import { syncImsCredentials } from "#lib/aio/ims-credentials";
import { GROUPS, labelChecks } from "#lib/checks/common";
import { checkActionReferences } from "#lib/checks/references";
import { BaseCommand } from "#lib/command";
import { APP_CONFIG_PATH } from "#lib/files";
import { hookExtensionFlag } from "#lib/flags";
import { describeProject } from "#lib/project";
import { getPairKey } from "#lib/sync/ext-config";
import { describeSync, syncProject } from "#lib/sync/reconcile";

import type { ExtensionNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { Document } from "yaml";

/** The extension point whose actions read the IMS credentials from legacy inputs. */
const EXTENSIBILITY_EXTENSION_POINT_ID = "commerce/extensibility/1";

/** The start of the names of the legacy IMS credential inputs. */
const IMS_INPUT_PREFIX = "AIO_COMMERCE_AUTH_IMS_";

/**
 * Lists the actions of an `ext.config.yaml` that have a legacy IMS credential input.
 *
 * @param doc - The `ext.config.yaml`.
 *
 * @returns The runtime package and the name of each action.
 */
function findImsInputActions(doc: Document) {
  const packages = doc.getIn(["runtimeManifest", "packages"]);

  if (!isMap(packages)) {
    return [];
  }

  return packages.items.flatMap((pkg) => {
    const actions = isMap(pkg.value) ? pkg.value.get("actions") : undefined;

    if (!isMap(actions)) {
      return [];
    }

    return actions.items
      .filter(({ value }) => {
        const inputs = isMap(value) ? value.get("inputs") : undefined;
        return (
          isMap(inputs) &&
          inputs.items.some((input) =>
            getPairKey(input).startsWith(IMS_INPUT_PREFIX),
          )
        );
      })
      .map((action) => ({
        action: getPairKey(action),
        package: getPairKey(pkg),
      }));
  });
}

export default class PreAppBuild extends BaseCommand<typeof PreAppBuild> {
  public static override hidden = true;
  public static override summary =
    "Prepare the app project for App Builder's build, from the pre-app-build hook";

  public static override description =
    "Runs sync for the extension point, then checks what sync can't fix and exits with 1 when a check fails. For commerce/extensibility/1 it also copies the workspace's OAuth Server-to-Server credential to the legacy AIO_COMMERCE_AUTH_IMS_* variables and warns about the actions that still have one of those inputs, and when the Admin UI has a view it sets NODE_ENV=production in .env.";

  public static override flags = { extension: hookExtensionFlag };

  public async run() {
    const root = this.projectRoot;
    const scope = this.flags.extension;
    const { log } = this.output;
    const description = await describeProject(root);
    const synced = await syncProject(root, description, {
      diagnostics: this.diagnostics,
      log,
      scope,
    });

    const receipt = describeSync(synced);

    if (receipt !== undefined) {
      log.success.tight(receipt);
    }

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

    const references = await checkActionReferences(
      root,
      description.actionReferences.filter(inScope),
    );

    if (references.status !== "passed") {
      this.output.checks(labelChecks(GROUPS.local, [references]));
      this.failWith();
    }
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

    const files = new ProjectDraft(this.projectRoot);
    const generated: string[] = [];
    const own: string[] = [];

    for (const { extConfigPath, packages } of extensions) {
      // biome-ignore lint/performance/noAwaitInLoops: The edits share one draft, which reads each file once.
      const found = await files.editYaml(extConfigPath, findImsInputActions);

      for (const { action, package: name } of found) {
        if (Object.hasOwn(packages, name)) {
          generated.push(`${name}/${action}`);
        } else {
          own.push(`${name}/${action}`);
        }
      }
    }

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
