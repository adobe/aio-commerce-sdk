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

import { Flags } from "@oclif/core";

import { associatedInstanceFlag } from "#aio/instance";
import { BaseCommand } from "#base/command";
import { ExitCode } from "#base/error";
import { localChecks, reportChecks } from "#diagnostics/checks";
import { diagnoseLive } from "#diagnostics/live-checks";

import type { Check } from "#diagnostics/checks";

export default class Doctor extends BaseCommand<typeof Doctor> {
  public static override summary =
    "Diagnose the app's project files, workspace, association and installation.";

  public static override description =
    "Checks, without changing anything, the project's files first: that sync would change none of them, that the runtime actions app.commerce.config references exist, that the encryption key is valid when a config field is a password, and that webpack compiles TypeScript actions. Then it checks that a workspace is selected, aio is logged in, the workspace is associated with a Commerce instance and the app is installed there. An explicit --instance is compared with the association, never used instead of it. Exits with 1 when a check fails.";

  public static override enableJsonFlag = true;

  public static override flags = {
    instance: associatedInstanceFlag,
    local: Flags.boolean({
      description:
        "Check only the project's files, without calling any service.",
    }),
  };

  public async run() {
    const checks: Check[] = await localChecks(this.projectRoot);

    if (!this.flags.local) {
      const live = await diagnoseLive(this.flags.instance);

      checks.push(...live.checks);
    }

    if (!this.jsonEnabled()) {
      reportChecks(checks, this.output.log);
    }

    if (checks.some((check) => check.status === "fail")) {
      if (this.jsonEnabled()) {
        this.logJson({ checks });
      }

      return this.exit(ExitCode.Failed);
    }

    return { checks };
  }
}
