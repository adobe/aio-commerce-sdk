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

import { readRemovedAssociations } from "#lib/associations";
import {
  createNotAssociatedError,
  describeTarget,
} from "#lib/lifecycle/app-command";
import { LifecycleCommand, runFlags } from "#lib/lifecycle/command";
import {
  createRunNotFoundError,
  readRun,
  syncRunOnce,
} from "#lib/lifecycle/read-run";
import { OPERATIONS } from "#lib/lifecycle/run";

import type {
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/**
 * Finds a run among the workspace's removed associations without changing anything: the given
 * one, or the newest run of the operation across them.
 *
 * @param associations - The removed associations.
 * @param operation - The operation of the run.
 * @param runId - The run to find, or `undefined` for the newest one.
 *
 * @returns The run and the association it belongs to, or `undefined` when none of them has it.
 */
async function findRemovedRun(
  associations: Association[],
  operation: LifecycleOperation,
  runId: string | undefined,
) {
  const found = await Promise.all(
    associations.map(async (association) => {
      try {
        return {
          association,
          run: await readRun(association, operation, runId),
        };
      } catch (error) {
        if (error instanceof CommandError && error.code === "run-not-found") {
          return null;
        }

        throw error;
      }
    }),
  );

  return found
    .filter((entry) => entry !== null)
    .toSorted(
      (left, right) =>
        Date.parse(right.run.startedAt) - Date.parse(left.run.startedAt),
    )[0];
}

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
    const { follow } = this.flags;
    const runId = this.args["run-id"];
    const association = await this.findAssociation(this.flags);
    let state: RunStatus | undefined;
    let notFound: CommandError | undefined;

    try {
      if (association) {
        state = await this.output.spinner(
          `Reading the ${OPERATIONS[operation].noun} run`,
          async () =>
            follow
              ? await readRun(association, operation, runId)
              : await syncRunOnce(association, operation, runId),
        );
      }
    } catch (error) {
      if (!(error instanceof CommandError && error.code === "run-not-found")) {
        throw error;
      }

      notFound = error;
    }

    if (association !== null && state !== undefined) {
      return {
        ...(await this.settleRun(association, operation, state, { follow })),
        target: association.target,
      };
    }

    // Removed associations are found by their workspace, which `--extension` doesn't name.
    const workspace = await this.findWorkspace(this.flags);
    const { found, named } = await this.output.spinner(
      `Checking earlier associations for the ${OPERATIONS[operation].noun} run`,
      async () => {
        const removed = workspace
          ? await readRemovedAssociations(
              workspace,
              async () => await this.readToken(),
              this.diagnostics,
            )
          : [];
        const associations = removed.map((entry) => this.nameApp(entry));

        return {
          found: await findRemovedRun(associations, operation, runId),
          named: associations,
        };
      },
    );

    if (found === undefined) {
      throw (
        notFound ??
        (named.length > 0
          ? createRunNotFoundError(operation, runId, named[0].appArgs)
          : createNotAssociatedError(this.namedWorkspace(this.flags)))
      );
    }

    this.printContext({
      baseUrl: found.association.instance.baseUrl,
      source: "removed",
      workspace: this.describeWorkspace(found.association, this.flags),
    });

    return {
      ...(await this.settleRun(found.association, operation, found.run, {
        follow,
      })),
      target: describeTarget(found.association, "association"),
    };
  }
}
