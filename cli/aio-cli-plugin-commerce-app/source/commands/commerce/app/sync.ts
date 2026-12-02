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

import { BaseCommand } from "#base/command";
import { extensionFlag } from "#base/flags";
import { log } from "#output/log";
import { syncProject } from "#sync/run";

export default class Sync extends BaseCommand<typeof Sync> {
  public static override summary =
    "Update the project's files to what its app.commerce.config needs.";

  public static override description =
    "Reads app.commerce.config with the project's @adobe/aio-commerce-lib-app and updates the generated files, the ext.config.yaml files, app.config.yaml, install.yaml and package.json, keeping what you added to them. Then it installs the packages it declared, bundles a TypeScript app config, and creates the encryption key when a config field is a password and the key is missing. It is safe to run at any time, and the pre-app-build hook runs it on every build.";

  public static override hiddenAliases = ["commerce:app:generate"];

  public static override flags = { extension: extensionFlag };

  public async run() {
    const result = await syncProject(this.projectRoot, {
      report: (message, level, options) => {
        log[level](message, options);
      },
      scope: this.flags.extension,
    });

    const spacing =
      result.installed.length > 0 || result.createdKey ? 0 : undefined;

    log.success(
      result.changes.length === 0
        ? "The project's files already match app.commerce.config."
        : "The project's files match app.commerce.config.",
      { spacing },
    );
  }
}
