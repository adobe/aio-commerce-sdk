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

import {
  isRunFinished,
  LIFECYCLE_OPERATIONS,
} from "@aio-commerce-sdk/cams-client";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import {
  OWNER_PID_ENV,
  waitForOwnerExit,
} from "@aio-commerce-sdk/scripting-utils/process";
import { Args } from "@oclif/core";
import * as v from "valibot";

import { createTokenReader } from "#aio/auth";
import { readWorkspace } from "#aio/config";
import { BaseCommand } from "#base/command";
import { findAssociation } from "#cams/association";
import {
  describeRun,
  followRun,
  newestStatusEntry,
  readRun,
  removeAssociation,
  runFailedError,
} from "#cams/lifecycle";
import { createLineProgress } from "#cams/progress";

/** How long the watcher waits for a token. It has no terminal to answer a login. */
const TOKEN_TIMEOUT_MS = 30_000;

/** How many syncs in a row may fail before the watcher stops: an hour, for a laptop that sleeps. */
const MAX_CONSECUTIVE_FAILURES = 1800;

export default class Watch extends BaseCommand<typeof Watch> {
  public static override hidden = true;

  public static override summary =
    "Follow a lifecycle run in the background after the command that started it ends.";

  public static override description =
    "The lifecycle commands start it. It waits until the command that started it ends, then syncs the run until it ends, and for an uninstallation removes the association.";

  public static override args = {
    operation: Args.custom({
      options: [...LIFECYCLE_OPERATIONS],
      parse: async (input) =>
        parseOrThrow(v.picklist(LIFECYCLE_OPERATIONS), input),
    })({ required: true }),
    "run-id": Args.string({ required: true }),
  };

  public async run() {
    const { operation } = this.args;
    const runId = this.args["run-id"];

    // Writes a line with a timestamp to the watcher's log, which is its stdout.
    const log = (line: string) => {
      this.output.log.message(`${new Date().toISOString()} ${line}`, {
        spacing: 0,
      });
    };

    if (process.env[OWNER_PID_ENV]) {
      await waitForOwnerExit();
    }

    log(`Following the ${operation} run ${runId}.`);

    const association = await findAssociation(
      readWorkspace(),
      createTokenReader(TOKEN_TIMEOUT_MS),
    );

    if (!association) {
      log("The workspace is not associated with a Commerce instance anymore.");

      return;
    }

    const started = await readRun(association, operation, runId);

    const { run } = isRunFinished(started)
      ? { run: started }
      : await followRun({
          association,
          maxConsecutiveFailures: MAX_CONSECUTIVE_FAILURES,
          operation,
          output: this.output,
          progress: createLineProgress(
            (current) => describeRun(operation, current),
            log,
          ),
          run: started,
        });

    if (run.status === "failed") {
      throw runFailedError(operation, run);
    }

    log(describeRun(operation, run));

    if (operation !== "uninstall") {
      return;
    }

    // Someone may have associated the app again since, and CAMS reuses the extension's id.
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    const newest = newestStatusEntry(extension);

    if (!(newest?.status === "UNINSTALLED" && newest.attemptId === runId)) {
      log(
        `The extension changed after the run (status ${newest?.status ?? "unknown"}), so the association stays.`,
      );

      return;
    }

    const removed = await removeAssociation(association);

    log(
      removed.kind === "unassociated"
        ? "Removed the association."
        : "The association was already removed.",
    );
  }
}
