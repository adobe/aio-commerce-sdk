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

import { Args } from "@oclif/core";

import { readWorkspace } from "#aio/config";
import { associatedInstanceFlag, followFlags } from "#base/flags";
import { requireAssociation } from "#cams/association";
import { LifecycleCommand, readRun } from "#cams/lifecycle";

export default class InstallStatus extends LifecycleCommand<
  typeof InstallStatus
> {
  public static override summary = "Show an installation run of the app.";

  public static override description =
    "Reads RUN-ID, else the newest installation run, without changing anything. With --follow, it syncs the run until it ends, which records its outcome in the Commerce App Management Service. Exits with 1 when the run failed.";

  public static override enableJsonFlag = true;

  public static override args = {
    "run-id": Args.string({ description: "The run to show." }),
  };

  public static override flags = {
    ...followFlags,
    instance: associatedInstanceFlag,
  };

  public async run() {
    const association = await requireAssociation(
      readWorkspace(),
      this.flags.instance,
    );

    const run = await readRun(association, "install", this.args["run-id"]);

    return await this.settleRun({
      association,
      follow: this.flags.follow,
      kind: run.status,
      operation: "install",
      run,
      timeoutMs: this.flags.timeout,
    });
  }
}
