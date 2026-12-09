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

import { BACKGROUND_RETRY } from "@adobe/aio-cli-lib-commerce";
import { emphasize } from "@adobe/aio-cli-lib-commerce/output";
import { waitForOwnerExit } from "@adobe/aio-cli-lib-commerce/process";
import { LIFECYCLE_OPERATIONS } from "@aio-commerce-sdk/cams-client";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import { Args, Flags } from "@oclif/core";
import { maxBy } from "es-toolkit";
import * as v from "valibot";

import { NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { LifecycleCommand, removeAssociation } from "#lib/lifecycle/command";
import { readRun } from "#lib/lifecycle/read-run";
import { describeRunEnd, statusCommand } from "#lib/lifecycle/run";

/** How long the watcher waits for a token. */
const TOKEN_TIMEOUT_MS = 30_000;

export default class Watch extends LifecycleCommand<typeof Watch> {
  public static override enableJsonFlag = false;
  public static override hidden = true;
  public static override summary =
    "Follow a lifecycle run in the background after the command that started it ends";

  public static override description =
    "The lifecycle commands start it. It waits until the command that started it ends, then syncs the run until it ends, and for an uninstallation removes the association and clears the instance from the app project's .aio.";

  public static override args = {
    operation: Args.custom({
      options: [...LIFECYCLE_OPERATIONS],
      parse: async (input) =>
        parseOrThrow(v.picklist(LIFECYCLE_OPERATIONS), input),
    })({ required: true }),
    "run-id": Args.string({ required: true }),
  };

  public static override flags = {
    workspace: Flags.string({
      description:
        "The workspace of the app, which the commands that start a run always pass.",
      required: true,
    }),
  };

  public async run() {
    const { operation } = this.args;
    const runId = this.args["run-id"];
    const log = (line: string) => {
      this.output.log.message.tight(`${new Date().toISOString()} ${line}`);
    };

    await waitForOwnerExit();

    log(`Following the ${operation} run ${emphasize(runId)}.`);
    const association = await this.findAssociation({
      tokenTimeoutMs: TOKEN_TIMEOUT_MS,
      workspace: this.flags.workspace,
    });

    if (!association) {
      log(NOT_ASSOCIATED_MESSAGE);
      return;
    }

    const { state: run } = await this.followRun(
      association,
      operation,
      await readRun(association, operation, runId),
      {
        resume: [
          ...statusCommand(operation, runId, association.appArgs),
          "--follow",
        ],
        retry: BACKGROUND_RETRY,
      },
    );

    log(describeRunEnd(operation, run));

    if (operation !== "uninstall") {
      return;
    }

    // Someone may have associated the app again since, and CAMS reuses the extension's id.
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    const newest = maxBy(extension.configuration.status, (entry) => entry.seq);

    if (!(newest?.status === "UNINSTALLED" && newest.attemptId === runId)) {
      log(
        `The extension changed after the run (status ${newest?.status ?? "unknown"}), so the association stays.`,
      );

      return;
    }

    const removed = await removeAssociation(association);

    if (this.inProject) {
      await this.bindInstance(null);
    }

    log(
      removed.kind === "unassociated"
        ? "Removed the association."
        : "The association was already removed.",
    );
  }
}
