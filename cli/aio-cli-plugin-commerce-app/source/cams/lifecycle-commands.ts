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
import { Args, Flags } from "@oclif/core";

import { associatedInstanceFlag } from "#aio/instance";
import { BaseCommand } from "#base/command";
import { CommandError, ExitCode } from "#base/error";
import {
  NOT_ASSOCIATED_MESSAGE,
  requireAssociation,
  resolveAssociation,
} from "#cams/association";
import {
  ALREADY_INSTALLED,
  adoptRunInProgress,
  createProgress,
  DOCTOR_HINT,
  describeRun,
  describeRunEnd,
  describeRunInProgress,
  followRun,
  OPERATIONS,
  operationCalls,
  readRun,
  refusalError,
  runFailedError,
  startWatcher,
  UP_TO_DATE,
} from "#cams/lifecycle";
import { value } from "#output/style";

import type {
  ExtensionStatus,
  InProgressRefusal,
  NotInstallableRefusal,
  PlanPreview,
  RunStatus,
  UpgradeConflictRefusal,
} from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";
import type { Association } from "#cams/association";
import type { Operation } from "#cams/lifecycle";

const DEFAULT_TIMEOUT = "5m";

const DURATION = /^(?<amount>\d+)(?<unit>[smh])$/u;

const UNIT_MS = new Map([
  ["h", 3_600_000],
  ["m", 60_000],
  ["s", 1000],
]);

/**
 * Parses a duration such as `90s`, `20m` or `1h` into milliseconds.
 *
 * @throws If the duration is not a positive whole number followed by `s`, `m` or `h`.
 */
function parseDuration(input: string) {
  const groups = DURATION.exec(input.trim())?.groups;
  const amount = Number(groups?.amount);
  const unitMs = groups && UNIT_MS.get(groups.unit);

  if (!(unitMs && amount > 0)) {
    throw new Error(
      `Expected a duration such as 90s, 20m or 1h, but got "${input}".`,
    );
  }

  return amount * unitMs;
}

/** `--follow` and `--timeout` of the commands that start or read a run. */
export const followFlags = {
  follow: Flags.boolean({
    description: "Follow the run until it succeeds or fails.",
  }),
  timeout: Flags.custom<number>({
    default: parseDuration(DEFAULT_TIMEOUT),
    defaultHelp: async () => DEFAULT_TIMEOUT,
    description:
      "How long to follow the run before exiting with 4, such as 90s, 20m or 1h. The run keeps going.",
    helpValue: "<duration>",
    parse: async (input) => parseDuration(input),
  })(),
};

/** `--follow` and `--timeout`, as a command parsed them. */
type FollowOptions = { follow: boolean; timeout: number };

const SENTENCE_END = /[.!?]$/u;

/** The statuses of an extension whose app is installed. */
const INSTALLED_STATUSES = new Set<ExtensionStatus>([
  "INSTALLED",
  "UPGRADE_AVAILABLE",
  "UPGRADE_SUCCEEDED",
  "UPGRADING",
]);

/** Base of the commands that start or read lifecycle runs, which all print their result with `--json`. */
export abstract class LifecycleCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  // oclif's help collects inherited static properties, such as `baseFlags`, only up to the first
  // class in the chain that has no static property of its own.
  public static override enableJsonFlag = true;

  /**
   * Reads the association the command acts on, for an operation that needs one.
   *
   * @param flags - The command's flags, with `--instance` when given.
   * @throws A {@link CommandError} If there is none, or `--instance` names another instance.
   */
  protected async requireAssociation(flags: { instance?: URL }) {
    const association = await requireAssociation(flags);
    this.instance = association.instance;
    return association;
  }

  /**
   * Reads the association the command acts on. Without one, an uninstallation has nothing left to
   * do, so for `uninstall` it prints that and returns `null`.
   *
   * @param operation - The operation the command runs or shows.
   * @param flags - The command's flags, with `--instance` when given.
   * @throws A {@link CommandError} If another operation finds no association, or `--instance`
   * names another instance.
   */
  protected async readAssociation(
    operation: Operation,
    flags: { instance?: URL },
  ) {
    if (operation !== "uninstall") {
      return await this.requireAssociation(flags);
    }

    const association = await resolveAssociation(flags);

    if (association) {
      this.instance = association.instance;
    } else {
      this.report(NOT_ASSOCIATED_MESSAGE);
    }

    return association;
  }

  /**
   * Ends the command with exit code 4 because the operation did not finish in time. It prints the
   * latest state, which is the `result` under `--json`, and what to run to continue.
   */
  protected exitNotReady(result: object, message: string, hint: string): never {
    if (this.jsonEnabled()) {
      this.logJson(result);
    } else {
      this.output.stderrLog.warn(`${message}\n${hint}`);
    }

    return this.exit(ExitCode.NotReady);
  }

  /**
   * Follows the run until it ends, with its progress for people.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to follow.
   * @param timeoutMs - How long to follow it.
   * @returns The run that succeeded, or the latest state with `timedOut` when the timeout passed
   * first.
   * @throws A {@link CommandError} If the run failed, or reading it failed.
   */
  protected async followWithProgress(
    association: Association,
    operation: Operation,
    run: RunStatus,
    timeoutMs: number,
  ) {
    return await followRun({
      association,
      operation,
      output: this.output,
      progress: this.jsonEnabled()
        ? undefined
        : createProgress(operation, this.output),
      run,
      timeoutMs,
    });
  }

  /**
   * Prints a run, and with `--follow` first follows it until it ends. Exits with 4 when the timeout
   * passes first.
   *
   * @returns The run, as it ended when the command followed it.
   * @throws A {@link CommandError} If the run failed.
   */
  protected async settleRun(
    association: Association,
    operation: Operation,
    run: RunStatus,
    { follow, timeout }: FollowOptions,
  ) {
    const { command } = OPERATIONS[operation];
    let settled = run;

    if (follow) {
      const followed = await this.followWithProgress(
        association,
        operation,
        run,
        timeout,
      );

      settled = followed.run;

      if (followed.timedOut) {
        this.exitNotReady(
          { kind: settled.status, run: settled },
          `${describeRun(operation, settled)} The timeout passed before it ended.`,
          `Run \`${command} status ${settled.id} --follow\` to keep following it.`,
        );
      }
    }

    if (settled.status === "failed") {
      throw runFailedError(operation, settled);
    }

    if (settled.status === "succeeded") {
      this.report(describeRunEnd(operation, settled), this.output.log.success);
    } else {
      this.report(
        `${describeRun(operation, settled)}\nFollow it with \`${command} status ${settled.id} --follow\`.`,
      );
    }

    return settled;
  }

  /**
   * Prints the run that a start began, or the one in progress that it was refused for, and
   * returns it as the command's result. It leaves the watcher behind to follow the run after the
   * command ends, and with `--follow` it waits for the end first.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation that started.
   * @param outcome - The start's outcome: the started run, or the refusal for a run in progress.
   * @param flags - `--follow` and `--timeout`.
   * @throws A {@link CommandError} If the run failed, or no run of the operation is in progress.
   */
  protected async settleStart(
    association: Association,
    operation: Operation,
    outcome:
      | { kind: "started"; run: RunStatus }
      | InProgressRefusal
      | UpgradeConflictRefusal,
    flags: FollowOptions,
  ) {
    const started =
      outcome.kind === "started"
        ? outcome.run
        : await adoptRunInProgress(association, operation, outcome);

    const watcherLog = startWatcher(operation, started);

    if (watcherLog) {
      this.logger.debug(`The watcher logs to ${watcherLog}`);
    }

    if (!(flags.follow || isRunFinished(started))) {
      this.report(
        watcherLog
          ? `A background process follows the run. Its log is ${watcherLog}.`
          : "Nothing follows the run in the background. Add --follow to wait for it.",
        this.output.log.info.tight,
      );
    }

    const run = await this.settleRun(association, operation, started, flags);

    if (flags.follow) {
      return { kind: run.status, run, watcherLog };
    }

    return {
      kind: outcome.kind === "started" ? "started" : "in-progress",
      run,
      watcherLog,
    };
  }

  /** Prints a plan for review, unless `--json` is on. */
  protected reportPlan({ plan }: PlanPreview) {
    if (this.jsonEnabled()) {
      return;
    }

    const versions = [plan.sourceVersion, plan.targetVersion]
      .filter((version) => version !== null)
      .map(value);

    this.output.log.info(
      `Plan ${value(plan.id)}: ${[plan.operation, ...versions].join(", ")}.`,
    );

    for (const issue of plan.issues) {
      if (issue.blocking) {
        this.output.log.error.tight(`Blocking: ${issue.message}`);
      } else {
        this.output.log.warn.tight(issue.message);
      }
    }
  }

  /**
   * Prints that the app is installed after CAMS refused an installation with `not-installable`,
   * which it answers both for an installed app and for an app in a state that allows no
   * installation, such as a failed upgrade or a removed association.
   *
   * @throws A {@link CommandError} If the app is not installed.
   */
  protected async reportInstalled(
    association: Association,
    refusal: NotInstallableRefusal,
  ) {
    const { currentStatus } = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    if (!(currentStatus && INSTALLED_STATUSES.has(currentStatus))) {
      const message = refusal.message || "The app can't be installed.";
      const sentence = SENTENCE_END.test(message) ? message : `${message}.`;

      throw new CommandError({
        code: refusal.kind,
        hint: DOCTOR_HINT,
        message: `${sentence} Its status is ${currentStatus ?? "unknown"}.`,
      });
    }

    this.report(ALREADY_INSTALLED);
    return { kind: "already-installed" as const, status: currentStatus };
  }
}

/** Base of the `status` commands, which show a run of their operation. */
export abstract class RunStatusCommand extends LifecycleCommand<
  typeof RunStatusCommand
> {
  public static override args = {
    "run-id": Args.string({ description: "The run to show." }),
  };

  public static override flags = {
    ...followFlags,
    instance: associatedInstanceFlag,
  };

  protected abstract readonly operation: Operation;

  public async run() {
    const { operation } = this;
    const association = await this.readAssociation(operation, this.flags);

    if (!association) {
      return { kind: "already-unassociated" as const };
    }

    const run = await this.settleRun(
      association,
      operation,
      await readRun(association, operation, this.args["run-id"]),
      this.flags,
    );

    return { kind: run.status, run };
  }
}

/** Base of the `preview` commands, which ask the app for a plan of their operation without starting it. */
export abstract class PreviewCommand extends LifecycleCommand<
  typeof PreviewCommand
> {
  public static override flags = { instance: associatedInstanceFlag };

  protected abstract readonly operation: Operation;

  public async run() {
    const { operation } = this;
    const { command, noun } = OPERATIONS[operation];
    const association = await this.readAssociation(operation, this.flags);

    if (!association) {
      return { kind: "already-unassociated" as const };
    }

    const { client, extensionId } = association;
    const outcome = await operationCalls(client, operation).preview({
      extensionId,
    });

    switch (outcome.kind) {
      case "planned": {
        this.reportPlan(outcome.preview);
        return outcome;
      }

      case "validated":
      case "no-plan": {
        this.report(
          `The app has no ${noun} plan. \`${command}\` starts the ${noun} without one.`,
        );

        return outcome;
      }

      case "already-current": {
        this.report(operation === "install" ? ALREADY_INSTALLED : UP_TO_DATE);
        return outcome;
      }

      case "not-installable": {
        return await this.reportInstalled(association, outcome);
      }

      case "in-progress": {
        this.report(describeRunInProgress(outcome));
        return outcome;
      }

      default: {
        throw refusalError(operation, outcome);
      }
    }
  }
}
