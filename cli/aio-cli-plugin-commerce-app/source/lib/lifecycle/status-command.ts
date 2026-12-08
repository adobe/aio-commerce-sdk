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

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { Args } from "@oclif/core";

import { readRemovedAssociations } from "#lib/cams";
import {
  createNotAssociatedError,
  describeTarget,
  LifecycleCommand,
  runFlags,
} from "#lib/lifecycle/command";
import {
  createRunNotFoundError,
  findRemovedRun,
  readRun,
  syncRunOnce,
} from "#lib/lifecycle/run";

import type {
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";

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
   * Prints RUN-ID, else the newest run of the operation for the workspace, and with `--follow`
   * follows it until it ends. A run of the association syncs once first, which records its
   * progress in CAMS; a run of an association the workspace no longer has is only read.
   *
   * @param operation - The operation of the run.
   *
   * @returns The run and its target, and with `--follow` whether the timeout passed first.
   * @throws A {@link CommandError} If the workspace never had an association, there is no such run,
   * or it failed while the command followed it.
   */
  protected async showRun(operation: LifecycleOperation) {
    const { follow, instance } = this.flags;
    const runId = this.args["run-id"];
    const association = await this.findAssociation({ instance });
    let state: RunStatus | undefined;
    let notFound: CommandError | undefined;

    try {
      if (association) {
        state = follow
          ? await readRun(association, operation, runId)
          : await syncRunOnce(association, operation, runId);
      }
    } catch (error) {
      if (!(error instanceof CommandError && error.code === "run-not-found")) {
        throw error;
      }

      notFound = error;
    }

    if (association && state) {
      return {
        ...(await this.settleRun(association, operation, state, { follow })),
        target: association.target,
      };
    }

    const removed = await readRemovedAssociations(
      async () => await this.readToken(),
      this.diagnostics,
    );
    const found = await findRemovedRun(removed, operation, runId);

    if (!found) {
      throw (
        notFound ??
        (removed.length > 0
          ? createRunNotFoundError(operation, runId)
          : createNotAssociatedError())
      );
    }

    this.printContext({
      baseUrl: found.association.instance.baseUrl,
      source: "association",
    });

    return {
      ...(await this.settleRun(found.association, operation, found.run, {
        follow,
      })),
      target: describeTarget(found.association, "association"),
    };
  }
}
