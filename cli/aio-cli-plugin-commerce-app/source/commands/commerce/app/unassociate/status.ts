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
import { assertAssociatedInstance, findAssociation } from "#cams/association";
import { LifecycleCommand, readRun } from "#cams/lifecycle";

export default class UnassociateStatus extends LifecycleCommand<
  typeof UnassociateStatus
> {
  public static override summary =
    "Show the uninstallation run of an unassociation.";

  public static override description =
    "Reads RUN-ID, else the newest uninstallation run, without changing anything. With --follow, it syncs the run until it ends. Once the association is removed there is no run to read, and the command reports the workspace as unassociated with exit code 0.";

  public static override enableJsonFlag = true;

  public static override args = {
    "run-id": Args.string({ description: "The run to show." }),
  };

  public static override flags = {
    ...followFlags,
    instance: associatedInstanceFlag,
  };

  public async run() {
    const association = await findAssociation(readWorkspace());

    if (!association) {
      this.report("The workspace is not associated with a Commerce instance.");

      return { kind: "unassociated" as const };
    }

    assertAssociatedInstance(association, this.flags.instance);

    const run = await readRun(association, "uninstall", this.args["run-id"]);

    return await this.settleRun({
      association,
      follow: this.flags.follow,
      kind: run.status,
      operation: "uninstall",
      run,
      timeoutMs: this.flags.timeout,
    });
  }
}
