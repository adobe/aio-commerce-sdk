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

import { isRunFinished } from "@aio-commerce-sdk/cams-client";
import {
  getTempLogPath,
  spawnDetached,
} from "@aio-commerce-sdk/scripting-utils/process";
import { omit } from "es-toolkit";

import { toRefusalError } from "#lib/lifecycle/refusals";
import { buildChildEnv } from "#lib/process";

import type {
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { ILogObj, Logger } from "tslog";
import type { Association } from "#lib/cams";
import type { CommandError } from "#lib/errors";

/**
 * Starts the detached watcher that follows the run after the command ends, and for an
 * uninstallation then removes the association. It is not started for a run that ended, nor in CI,
 * and it logs the path of its log on `logger`.
 *
 * @param operation - The operation of the run.
 * @param run - The run to follow.
 * @param logger - The command's diagnostics logger.
 * @returns The path of the watcher's log, or `undefined` when no watcher started.
 */
export function startWatcher(
  operation: LifecycleOperation,
  run: RunStatus,
  logger: Logger<ILogObj>,
) {
  const [, script] = process.argv;

  if (isRunFinished(run) || process.env.CI || !script) {
    return;
  }

  const logPath = getTempLogPath(`aio-commerce-app-${operation}-${run.id}`);
  const watcher = spawnDetached({
    args: ["commerce", "app", "watch", operation, run.id],
    // No FORCE_COLOR keeps ANSI codes out of the log, and with CI aio's login fails at once.
    env: { ...omit(buildChildEnv(), ["FORCE_COLOR"]), CI: "true" },
    logPath,
    script,
  });

  if (!watcher) {
    return;
  }

  logger.debug(`The watcher logs to ${logPath}`);
  return logPath;
}

/**
 * Removes the association once the app is uninstalled. An association that is already gone counts
 * as removed.
 *
 * @param association - The association to remove.
 * @throws A {@link CommandError} If CAMS refuses, for example while a run is in progress.
 */
export async function removeAssociation(association: Association) {
  const deletion = await association.client.deleteExtension({
    extensionId: association.extensionId,
  });

  switch (deletion.kind) {
    case "unassociated": {
      return {
        appCleanup: deletion.unassociation.appCleanup,
        kind: deletion.kind,
      };
    }

    case "already-unassociated": {
      return { kind: deletion.kind };
    }

    default: {
      throw toRefusalError("uninstall", deletion);
    }
  }
}
