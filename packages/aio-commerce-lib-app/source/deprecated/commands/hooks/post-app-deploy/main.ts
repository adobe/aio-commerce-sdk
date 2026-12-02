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

import { HTTP_CONFLICT } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import {
  getTempLogPath,
  spawnDetached,
} from "@aio-commerce-sdk/scripting-utils/process";
import {
  detectPackageManager,
  getExecCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { consola } from "consola";
import { colors } from "consola/utils";

import { parseCommerceAppConfig } from "#config/lib/parser";
import {
  createCamsContext,
  findWorkspaceExtension,
  requireCommerceInstance,
} from "#deprecated/commands/common/cams/context";
import { reportFailure } from "#deprecated/commands/common/cams/report";
import { noticeInterrupt } from "#deprecated/commands/hooks/post-app-deploy/interrupt";
import {
  describeOutcome,
  followUntilSettled,
  whenStatusChanges,
} from "#deprecated/commands/upgrade/poll";

import type {
  CamsInstanceApiClient,
  Plan,
  RunStatus,
  UpgradePreviewOutcome,
  UpgradeStartOutcome,
} from "@aio-commerce-sdk/cams-client";
import type { InterruptNotice } from "#deprecated/commands/hooks/post-app-deploy/interrupt";

/** The codes that end the hook without an upgrade and without an error. */
type SkipCode =
  | "already-current"
  | "not-associated"
  | "not-installed"
  | "in-progress"
  | "upgrade-conflict"
  | "hook-disabled";

/** The skip codes the service answers with when it refuses to plan the upgrade. */
type RefusalCode = Exclude<SkipCode, "hook-disabled">;

/** How the hook ended when it did not fail. */
type HookResult =
  | { kind: "skipped"; code: SkipCode }
  | { kind: "planned"; plan: Plan }
  | { kind: "upgraded"; runId: string };

const SKIP_MESSAGES: Record<RefusalCode, string> = {
  "already-current": "The app is already up to date.",
  "in-progress": "An upgrade is already in progress.",
  "not-associated":
    "The app is not associated with a Commerce instance. Nothing to upgrade.",
  "not-installed":
    "The app is not installed on the Commerce instance. Nothing to upgrade.",
  "upgrade-conflict":
    "Another upgrade of this app is in progress or an automatic upgrade is pending. Try again in a few minutes.",
};

/**
 * Asks the service to plan the upgrade.
 * @returns The plan, or the code of the reason the upgrade does not apply.
 */
async function planUpgrade(client: CamsInstanceApiClient, extensionId: string) {
  let preview: UpgradePreviewOutcome;
  try {
    preview = await client.previewUpgrade({ extensionId });
  } catch (error) {
    if (error instanceof CamsClientError && error.status === HTTP_CONFLICT) {
      throw new Error(`The upgrade was not planned: ${error.message}`, {
        cause: error,
      });
    }

    throw error;
  }

  switch (preview.kind) {
    case "planned": {
      return preview.preview.plan;
    }

    case "already-current":
    case "in-progress":
    case "not-associated":
    case "not-installed":
    case "upgrade-conflict": {
      return preview.kind;
    }

    default: {
      throw new Error(`The upgrade was not planned: ${preview.message}`);
    }
  }
}

/** Starts the planned upgrade and returns the new run. */
async function startUpgrade(
  client: CamsInstanceApiClient,
  extensionId: string,
  plan: Plan,
) {
  let started: UpgradeStartOutcome;
  try {
    started = await client.startUpgrade({ extensionId, planId: plan.id });
  } catch (error) {
    if (error instanceof CamsClientError && error.status === HTTP_CONFLICT) {
      throw new Error(`The upgrade was not started: ${error.message}`, {
        cause: error,
      });
    }

    throw error;
  }

  if (started.kind !== "started") {
    throw new Error(`The upgrade was not started: ${started.message}`);
  }

  return started.run;
}

/**
 * Starts the watcher that follows the run if this process stops. The run goes on without the
 * watcher.
 *
 * @returns Whether the watcher started.
 */
function startBackgroundWatcher(extensionId: string, started: RunStatus) {
  const logPath = getTempLogPath(`aio-commerce-upgrade-${started.id}`);
  const args = ["upgrade", "watch", extensionId, started.id];

  consola.debug("Starting the watcher.", { args, logPath });
  const watcher = spawnDetached({
    args,
    logPath,
    onError: (error) => {
      consola.debug("The watcher could not start.", { args, error, logPath });
    },
    script: process.argv[1],
  });

  if (!watcher) {
    return false;
  }

  consola.debug(`Watcher log: ${logPath}`);
  return true;
}

/** Polls the run and prints its progress until it settles. Throws when it does not succeed. */
async function followRun(
  client: CamsInstanceApiClient,
  extensionId: string,
  started: RunStatus,
) {
  const result = await followUntilSettled(
    client,
    { extensionId, runId: started.id },
    {
      onRetry: (error) => {
        consola.warn(`${error.message}. Trying again.`);
      },
      onStatus: whenStatusChanges((status) => {
        consola.start(`App upgrade is ${colors.yellow(status.status)}.`);
      }),
    },
  );

  const outcome = describeOutcome(result, started.id);
  if (!outcome.succeeded) {
    throw new Error(outcome.message, {
      cause: result.kind === "finished" ? undefined : result.error,
    });
  }

  consola.success(`${outcome.message}\n`);
}

/**
 * The command that runs `upgrade status` with the package manager of the project. It is `npx`
 * when the package manager cannot be detected.
 */
async function getStatusCommand() {
  const packageManager = await detectPackageManager(process.cwd()).catch(
    () => "npm" as const,
  );

  return `${getExecCommand(packageManager)} aio-commerce-lib-app upgrade status`;
}

/** Plans, starts and follows the upgrade. Tells `interrupt` the run id once the run exists. */
async function runHook(interrupt: InterruptNotice): Promise<HookResult> {
  const appConfig = await parseCommerceAppConfig();
  const { upgradeMode } = appConfig.metadata;

  console.log(""); // Leave a bit of whitespace before the output to make it more readable.
  consola.start("Checking the status of the app...");

  const context = createCamsContext();
  consola.debug(`Service: ${context.baseUrl}`);

  const extension = await findWorkspaceExtension(context);
  if (!extension) {
    consola.info(`${SKIP_MESSAGES["not-associated"]}\n`);
    return { code: "not-associated", kind: "skipped" };
  }

  const { id: extensionId } = extension;
  const client = context.createInstanceClient(
    requireCommerceInstance(extension),
  );
  consola.start("Checking if the app needs an upgrade...");

  const plan = await planUpgrade(client, extensionId);
  if (typeof plan === "string") {
    consola.info(`${SKIP_MESSAGES[plan]}\n`);
    return { code: plan, kind: "skipped" };
  }

  if (upgradeMode === "manual") {
    consola.success(
      `Upgrade detected. A plan has been created but will not be executed since ${colors.cyan("metadata.upgradeMode")} is set to ${colors.cyan("manual")}.\n`,
    );
  } else {
    consola.success(
      `Upgrade detected. A plan has been created and execution will begin shortly since ${colors.cyan("metadata.upgradeMode")} is set to ${colors.cyan("auto")}.\n`,
    );
  }

  consola.debug({
    message: JSON.stringify(plan, null, 2),
    title: "Upgrade Plan\n\n",
    type: "box",
  });

  if (upgradeMode === "manual") {
    return { kind: "planned", plan };
  }

  if (plan.issues.some((issue) => !issue.blocking)) {
    consola.warn(
      `In ${colors.cyan("auto")} mode, all the non-blocking issues of the plan are acknowledged automatically.`,
    );
  }

  const started = await startUpgrade(client, extensionId, plan);
  interrupt.setRunId(started.id);

  consola.info(`App upgrade started (run ${colors.cyan(started.id)}).`);
  if (startBackgroundWatcher(extensionId, started)) {
    interrupt.setWatcherStarted();
  }

  await followRun(client, extensionId, started);
  return { kind: "upgraded", runId: started.id };
}

/**
 * Runs the hook: plans an upgrade of the app and, with `metadata.upgradeMode` set to `auto`, starts
 * it and follows it until it settles.
 *
 * The hook runs after the deploy, so it cannot undo it. Its exit code only reports what the
 * upgrade did.
 *
 * @throws When the upgrade is refused, fails or does not finish in time.
 */
export async function run(): Promise<HookResult> {
  if (
    process.env.AIO_CLI_ENV === "stage" &&
    process.env.AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK
  ) {
    consola.warn(
      `The post-app-deploy hook was skipped because ${colors.cyan("AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK")} is set.\n`,
    );
    return { code: "hook-disabled", kind: "skipped" };
  }

  const statusCommand = await getStatusCommand();
  const interrupt = noticeInterrupt(statusCommand);

  try {
    return await runHook(interrupt);
  } finally {
    interrupt.dispose();
  }
}

export async function exec() {
  try {
    await run();
  } catch (error) {
    reportFailure(error);
    process.exit(1);
  }
}
