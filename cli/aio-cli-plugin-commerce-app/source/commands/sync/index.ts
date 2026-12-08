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

import { CommandError } from "@adobe/aio-cli-lib-commerce";

import { isSameInstance } from "#lib/aio/instance";
import { readAssociation } from "#lib/cams";
import { BaseCommand, toCommandError } from "#lib/command";
import { extensionFlag } from "#lib/flags";
import { syncProject } from "#lib/sync/reconcile";

export default class Sync extends BaseCommand<typeof Sync> {
  public static override summary =
    "Update the app project's files to what its app.commerce.config needs";

  public static override description =
    "Reads app.commerce.config with the app project's @adobe/aio-commerce-lib-app and updates the generated files, the ext.config.yaml files, app.config.yaml, install.yaml and package.json, keeping what you added to them. Then it installs the packages the config needs, builds a TypeScript app config, and creates the encryption key when a config field is a password and the key is missing. When the workspace is associated with a Commerce instance, it also records that instance in the project's .aio. It is safe to run at any time, and the pre-app-build hook runs it on every build, without the .aio step.";

  public static override examples = ["<%= config.bin %> <%= command.id %>"];

  public static override hiddenAliases = ["commerce:app:generate"];
  public static override flags = { extension: extensionFlag };

  public async run() {
    const { log } = this.output;
    const result = await syncProject(this.projectRoot, {
      diagnostics: this.diagnostics,
      log,
      scope: this.flags.extension,
    });

    log.success(
      result.changes.length === 0
        ? "The project's files already match app.commerce.config."
        : "The project's files match app.commerce.config.",
    );

    await this.recordAssociatedInstance();
  }

  /**
   * Records the instance the workspace is associated with in the project's `.aio`, when `.aio`
   * records none or another one. Warns when it can't read the association, and does nothing when
   * no workspace is selected or the workspace has no association.
   */
  private async recordAssociatedInstance() {
    const { log } = this.output;
    let association: Awaited<ReturnType<typeof readAssociation>>;
    try {
      association = await readAssociation(
        async () => await this.readToken({ login: false }),
        this.diagnostics,
      );
    } catch (error) {
      if (
        !(
          error instanceof CommandError &&
          error.code === "workspace-not-selected"
        )
      ) {
        log.warn(
          `Couldn't check which instance the workspace is associated with: ${toCommandError(error).message}`,
        );
      }

      return;
    }

    if (!association) {
      return;
    }

    const { baseUrl } = association.instance;
    const saved = await this.resolveInstanceOrWarn();

    if (
      saved?.source === "local" &&
      isSameInstance(association.instance, saved.baseUrl)
    ) {
      return;
    }

    await this.bindInstance(baseUrl);
    log.success(
      `.aio now records ${baseUrl}, the instance this workspace is associated with.`,
    );
  }
}
