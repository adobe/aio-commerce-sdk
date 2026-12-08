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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import {
  getPackageManager,
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";

import { BaseCommand } from "#lib/command";
import { findMigrations, MIGRATIONS } from "#lib/migrations";
import { installPackages } from "#lib/packages";
import {
  hasUsableLibApp,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  MINIMUM_LIB_APP_VERSION,
} from "#lib/project";

export default class Migrate extends BaseCommand<typeof Migrate> {
  public static override summary =
    "Move an app project set up by the aio-commerce-lib-app commands to this plugin";

  public static override description =
    `Runs each migration whose old state it finds in the app project, and names each one it ran: hook-commands moves the hooks in app.config.yaml and the ext.config.yaml files from aio-commerce-lib-app hooks to aio commerce app hooks, action-inputs removes the AIO_COMMERCE_AUTH_IMS_* and LOG_LEVEL inputs that lib-app no longer gives its actions, postinstall removes aio-commerce-lib-app hooks postinstall from package.json, npm-scripts replaces aio-commerce-lib-app generate with aio commerce app sync in the package.json scripts, and lib-app installs ${LIB_APP} ${MINIMUM_LIB_APP_VERSION} or later with the app project's package manager. It records nothing, so running it again changes nothing. Run sync after it.`;

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --dry-run",
  ];

  public static override flags = { ...commerceFlags.dryRun };

  protected override readonly requiresLibApp = false;

  public async run() {
    const { log } = this.output;
    const libApp = `${LIB_APP}@${LIB_APP_INSTALL_RANGE}`;
    const upgradesLibApp = !hasUsableLibApp(this.projectRoot);

    if (this.flags["dry-run"]) {
      const migrations = await findMigrations(this.projectRoot);
      const changes: {
        action: string;
        resource: string;
        rows?: [string, string][];
        summary: string;
      }[] = migrations.map(({ name, paths, planned }) => ({
        action: "migrate",
        resource: name,
        rows: paths.map((path) => ["File", path]),
        summary: `${planned} (${name}).`,
      }));

      if (upgradesLibApp) {
        const packageManager = await getPackageManager(this.projectRoot);
        changes.push({
          action: "install",
          resource: LIB_APP,
          summary: `Would install ${libApp} with ${packageManager.name} (lib-app).`,
        });
      }

      return this.preview({
        changes,
        target: { file: this.projectRoot, instance: null, org: null },
      });
    }

    this.output.context([["Project", this.projectRoot]]);
    let ran = 0;

    for (const { done, migrate, name } of MIGRATIONS) {
      const files = new ProjectDraft(this.projectRoot);
      // biome-ignore lint/performance/noAwaitInLoops: Each migration reads what the one before it wrote.
      await migrate(files);
      const paths = files.changes().map(({ path }) => path);

      if (paths.length === 0) {
        continue;
      }

      await files.commit();
      log.success(`${done} (${name})\n${formatList(paths)}`);
      ran += 1;
    }

    if (upgradesLibApp) {
      await installPackages(
        this.projectRoot,
        [libApp],
        async (packageManager) => await packageManager.add([libApp]),
        log,
        this.diagnostics,
      );
      log.success(`Upgraded ${LIB_APP} to ${LIB_APP_INSTALL_RANGE} (lib-app)`);
      ran += 1;
    }

    if (ran === 0) {
      log.info("The app project has nothing to migrate.");
      return;
    }

    this.output.next({
      command: ["aio", "commerce", "app", "sync"],
      label: "Update the app project's files to its lib-app",
    });
  }
}
