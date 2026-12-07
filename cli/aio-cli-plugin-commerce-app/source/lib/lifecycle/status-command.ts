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

import { LifecycleCommand, runFlags } from "#lib/lifecycle/command";
import { readRun } from "#lib/lifecycle/run";

import type { CommandError } from "@adobe/aio-cli-lib-commerce";
import type { LifecycleOperation } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/** Base of the `status` commands, which show a run of their operation. */
export abstract class RunStatusCommand extends LifecycleCommand<
  typeof RunStatusCommand
> {
  public static override args = {
    "run-id": Args.string({ description: "The run to show." }),
  };

  public static override flags = runFlags;

  /**
   * Prints RUN-ID, else the newest run of the operation, and with `--follow` first follows it until
   * it ends.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   *
   * @returns The run's status as `kind`, the run, and with `--follow` whether the timeout passed
   * first.
   * @throws A {@link CommandError} If there is no such run, or it failed.
   */
  protected async showRun(
    association: Association,
    operation: LifecycleOperation,
  ) {
    return await this.settleRun(
      association,
      operation,
      await readRun(association, operation, this.args["run-id"]),
      { follow: this.flags.follow },
    );
  }
}
