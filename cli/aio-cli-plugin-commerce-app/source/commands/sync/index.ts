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
    "Reads app.commerce.config with the app project's @adobe/aio-commerce-lib-app and updates the generated files, the ext.config.yaml files, app.config.yaml, install.yaml and package.json, keeping what you added to them. Then it installs the packages the config needs, builds a TypeScript app config, creates the encryption key when a config field is a password and the key is missing, and sets the variables that make aio app build run the hooks as they need, unless the app project sets them already. When the workspace is associated with a Commerce instance, it also records that instance in the project's .aio, and when it isn't, it clears the instance from .aio. It is safe to run at any time, and the pre-app-build hook runs it on every build, without the .aio step.";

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
   * Makes the project's `.aio` record the instance the workspace is associated with, or no instance
   * when the workspace has no association. Warns when it can't read the association or change
   * `.aio`, and does nothing when no workspace is selected.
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

    const saved = await this.resolveInstanceOrWarn();
    const recorded = saved?.source === "local" ? saved.baseUrl : null;

    if (!association) {
      if (recorded !== null) {
        await this.bindAndReport(null, {
          done: `.aio no longer records ${recorded}, since this workspace is not associated with a Commerce instance.`,
          failed: `.aio still records ${recorded}, though this workspace is not associated with a Commerce instance.`,
        });
      }

      return;
    }

    const { baseUrl } = association.instance;

    if (recorded === null || !isSameInstance(association.instance, recorded)) {
      await this.bindAndReport(baseUrl, {
        done: `.aio now records ${baseUrl}, the instance this workspace is associated with.`,
        failed: `.aio doesn't record ${baseUrl}, the instance this workspace is associated with.`,
      });
    }
  }

  /**
   * Binds an instance in `.aio`, or clears it, and says so. When the bind hook fails, it warns with
   * `failed`, the error's message and its next steps instead.
   *
   * @param baseUrl - The instance's base URL, or `null` to clear it.
   * @param messages - What to say when `.aio` changed, `done`, or when it couldn't, `failed`.
   */
  private async bindAndReport(
    baseUrl: string | null,
    messages: { done: string; failed: string },
  ) {
    const { log } = this.output;
    try {
      await this.bindInstance(baseUrl);
    } catch (error) {
      const { message, next } = toCommandError(error);
      log.warn(`${messages.failed} ${message}`);

      for (const step of next) {
        this.output.next(step);
      }

      return;
    }

    log.success(messages.done);
  }
}
