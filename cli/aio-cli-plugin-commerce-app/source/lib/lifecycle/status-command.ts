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
import { Args } from "@oclif/core";

import { LifecycleCommand, runFlags } from "#lib/lifecycle/command";
import { readRun, syncRunOnce } from "#lib/lifecycle/run";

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

  public static override usage = [
    "<%= command.id %> [RUN-ID] [-i <instance>] [--json]",
    "<%= command.id %> [RUN-ID] --follow [--timeout <duration>]",
  ];

  public static override flags = { ...commerceFlags.json, ...runFlags };

  /**
   * Prints RUN-ID, else the newest run of the operation, after one sync that records its progress
   * in CAMS, and with `--follow` follows it until it ends instead.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   *
   * @returns `unchanged` as `outcome`, the run, and with `--follow` whether the timeout passed
   * first.
   * @throws A {@link CommandError} If there is no such run, or it failed while the command followed
   * it.
   */
  protected async showRun(
    association: Association,
    operation: LifecycleOperation,
  ) {
    const { follow } = this.flags;
    const runId = this.args["run-id"];
    const state = follow
      ? await readRun(association, operation, runId)
      : await syncRunOnce(association, operation, runId);

    const settled = await this.settleRun(association, operation, state, {
      follow,
    });

    return { outcome: "unchanged" as const, ...settled };
  }
}
