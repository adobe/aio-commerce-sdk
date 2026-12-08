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
import { Flags } from "@oclif/core";

import { associatedInstanceFlag } from "#lib/aio/instance";
import { GROUPS, labelChecks } from "#lib/checks/common";
import { runLiveChecks } from "#lib/checks/live";
import { runLocalChecks } from "#lib/checks/local";
import { BaseCommand } from "#lib/command";

import { checkLatestVersions, checkPluginAppVersion } from "./versions";

import type { Check } from "#lib/checks/common";

export default class Doctor extends BaseCommand<typeof Doctor> {
  public static override summary =
    "Diagnose the app project's files, workspace, association and installation";

  public static override description =
    "First it checks, without changing anything, that neither migrate nor sync would change the app project, that the runtime actions app.commerce.config references exist, that the encryption key is valid when a config field is a password, that webpack compiles TypeScript actions, and that aio's @adobe/aio-cli-plugin-app is 14.11.0 or later, which the hooks need. Then it checks that a workspace is selected, aio is logged in, the workspace is associated with a Commerce instance and the app is installed there, and warns when aio or @adobe/aio-cli-plugin-app is behind its latest version. An explicit --instance is compared with the association, never used instead of it. It never opens a browser to log in, and runs without the app project's dependencies installed. Exits with 1 when a check fails.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --local",
    "<%= config.bin %> <%= command.id %> --json",
  ];

  public static override usage =
    "<%= command.id %> [--local] [-i <instance>] [--json]";

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    instance: associatedInstanceFlag,
    local: Flags.boolean({
      description:
        "Check only the app project's files, without calling any service.",
    }),
  };

  protected override readonly requiresLibApp = false;

  public async run() {
    const instance =
      this.flags.instance === undefined
        ? undefined
        : await this.resolveInstance(this.flags.instance);
    const reads = this.flags.local
      ? undefined
      : {
          saved: this.resolveInstance(),
          token: this.readToken({ login: false }),
        };
    // The reads end before the spinner starts, since nothing else may print while it spins.
    await Promise.allSettled([reads?.saved, reads?.token]);

    this.output.context([["Project", this.projectRoot]]);

    const checks = await this.output.spinner(
      "Checking the project's files",
      async (phase) => {
        const result: Check[] = [
          ...(await runLocalChecks(this.projectRoot)),
          ...labelChecks(GROUPS.local, [checkPluginAppVersion(this.config)]),
        ];

        if (reads) {
          phase(
            "Checking the workspace, the login, the association and the latest aio versions",
          );
          const [live, latest] = await Promise.all([
            runLiveChecks(
              async () => await reads.token,
              async () => await reads.saved,
              this.diagnostics,
              instance,
            ),
            checkLatestVersions(this.config, this.diagnostics),
          ]);
          result.push(...live.checks, ...labelChecks(GROUPS.live, [latest]));
        }

        return result;
      },
    );

    this.output.checks(checks);

    return checks.some((check) => check.status === "failed")
      ? this.failWith({ checks })
      : { checks };
  }
}
