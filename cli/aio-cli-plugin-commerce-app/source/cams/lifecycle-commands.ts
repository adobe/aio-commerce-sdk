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
import { ExitCode } from "#base/error";
import {
  NOT_ASSOCIATED,
  requireAssociation,
  resolveAssociation,
} from "#cams/association";
import {
  confirmInstalled,
  createProgress,
  describeRun,
  followRun,
  OPERATIONS,
  REFUSALS,
  readRun,
  refusalError,
  runFailedError,
  startWatcher,
} from "#cams/lifecycle";
import { isLiveTerminal } from "#output/streams";
import { value } from "#output/style";

import type {
  InstallationPreviewOutcome,
  InstallationStartOutcome,
  PlanPreview,
  Refusal,
  RunStatus,
  UninstallationPreviewOutcome,
  UninstallationStartOutcome,
  UpgradePreviewOutcome,
  UpgradeStartOutcome,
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

/** How a command settles a run it started, adopted or read. */
type SettleRunOptions = {
  association: Association;
  follow: boolean;

  /** How the command got the run, such as `started`, used as the result's `kind` unless the command followed the run to its end. */
  kind: string;
  operation: Operation;
  run: RunStatus;
  timeoutMs: number;
};

/** What a preview and a start of each operation can answer. */
type PreviewAndStartOutcomes = {
  install: InstallationPreviewOutcome | InstallationStartOutcome;
  uninstall: UninstallationPreviewOutcome | UninstallationStartOutcome;
  upgrade: UpgradePreviewOutcome | UpgradeStartOutcome;
};

/** How {@link LifecycleCommand.startWithPlan} ended for the operation. */
type PlannedStart<TOperation extends Operation> = {
  /** Whether the command printed the plan last, which the next line continues. */
  afterPlan: boolean;

  /** The start's outcome, or the preview's when it returned no plan. */
  outcome: Exclude<PreviewAndStartOutcomes[TOperation], { kind: "planned" }>;
};

/** Base of the commands that start or read lifecycle runs, which all print their result with `--json`. */
export abstract class LifecycleCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  // oclif's help collects inherited static properties, such as `baseFlags`, only up to the first
  // class in the chain that has no static property of its own.
  public static override enableJsonFlag = true;

  /**
   * Reads the association the command acts on. Without one, an uninstallation has nothing left to
   * do, so for `uninstall` it prints that and returns `null`.
   *
   * @throws A {@link CommandError} If another operation finds no association, or `--instance`
   * names another instance.
   */
  protected async readAssociation(
    operation: Operation,
    flags: { instance?: URL },
  ) {
    if (operation !== "uninstall") {
      return await requireAssociation(flags);
    }

    const association = await resolveAssociation(flags);

    if (!association) {
      this.report(NOT_ASSOCIATED.message);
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
   * Prints a run and returns it as the command's result. With `follow`, it first follows the run
   * until it ends, and exits with 4 when the timeout passes.
   *
   * @throws A {@link CommandError} If the run failed.
   */
  protected async settleRun(options: SettleRunOptions) {
    const { association, follow, operation, timeoutMs } = options;
    const { command } = OPERATIONS[operation];
    let { kind, run } = options;

    const afterProgressLines =
      follow &&
      !isRunFinished(run) &&
      !this.jsonEnabled() &&
      !isLiveTerminal(this.output);

    if (follow && !isRunFinished(run)) {
      const followed = await followRun({
        association,
        operation,
        output: this.output,
        progress: this.jsonEnabled()
          ? undefined
          : createProgress(operation, this.output),
        run,
        timeoutMs,
      });

      ({ run } = followed);

      kind = run.status;

      if (followed.timedOut) {
        this.exitNotReady(
          { kind, run },
          `${describeRun(operation, run)} The timeout passed before it ended.`,
          `Run \`${command} status ${run.id} --follow\` to keep following it.`,
        );
      }
    }

    if (run.status === "failed") {
      throw runFailedError(operation, run);
    }

    if (run.status === "succeeded") {
      this.report(
        describeRun(operation, run),
        "success",
        afterProgressLines ? { spacing: 0 } : undefined,
      );
    } else {
      this.report(
        `${describeRun(operation, run)}\nFollow it with \`${command} status ${run.id} --follow\`.`,
      );
    }

    return { kind, run };
  }

  /**
   * Prints a run that a start began or adopted, and returns it as the command's result. It leaves
   * the watcher behind to follow the run after the command ends, and with `follow` it waits for
   * the end first.
   *
   * @param afterPlan - Whether the command just printed the plan, which the line about the
   * watcher continues.
   * @throws A {@link CommandError} If the run failed.
   */
  protected async settleStartedRun(
    options: SettleRunOptions & { afterPlan: boolean },
  ) {
    const { follow, operation, run } = options;

    const watcherLog = isRunFinished(run)
      ? undefined
      : startWatcher(operation, run.id);

    if (watcherLog) {
      this.logger.debug(`The watcher logs to ${watcherLog}`);
    }

    if (!(follow || isRunFinished(run))) {
      this.report(
        watcherLog
          ? `A background process follows the run. Its log is ${watcherLog}.`
          : "Nothing follows the run in the background. Add --follow to wait for it.",
        "info",
        { spacing: options.afterPlan ? 0 : undefined },
      );
    }

    const result = await this.settleRun(options);

    return watcherLog ? { ...result, watcherLog } : result;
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
        this.output.log.error(`Blocking: ${issue.message}`, { spacing: 0 });
      } else {
        this.output.log.warn(issue.message, { spacing: 0 });
      }
    }
  }

  /**
   * Prints that the app is installed after CAMS refused an installation with `not-installable`.
   * @throws A {@link CommandError} If the app is not installed.
   */
  protected async reportInstalled(
    association: Association,
    refusal: Refusal<"not-installable">,
  ) {
    const installed = await confirmInstalled(association, refusal);

    this.report(REFUSALS["already-current"]("install").message);

    return installed;
  }

  /**
   * Starts the operation with `planId`, else with the plan of a new preview, which it prints.
   * @returns The start's outcome, or the preview's when it returned no plan.
   */
  protected startWithPlan<TOperation extends Operation>(
    association: Association,
    operation: TOperation,
    planId: string | undefined,
  ): Promise<PlannedStart<TOperation>>;

  protected async startWithPlan(
    association: Association,
    operation: Operation,
    planId: string | undefined,
  ): Promise<PlannedStart<Operation>> {
    const { client, extensionId } = association;
    const calls = OPERATIONS[operation];

    if (planId) {
      return {
        afterPlan: false,
        outcome: await client[calls.start]({ extensionId, planId }),
      };
    }

    const preview = await client[calls.preview]({ extensionId });

    if (preview.kind !== "planned") {
      return { afterPlan: false, outcome: preview };
    }

    this.reportPlan(preview.preview);

    return {
      afterPlan: true,
      outcome: await client[calls.start]({
        extensionId,
        planId: preview.preview.plan.id,
      }),
    };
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

  /** The operation whose runs the command shows. */
  protected abstract readonly operation: Operation;

  public async run() {
    const { operation } = this;
    const association = await this.readAssociation(operation, this.flags);

    if (!association) {
      return { kind: "unassociated" as const };
    }

    const run = await readRun(association, operation, this.args["run-id"]);

    return await this.settleRun({
      association,
      follow: this.flags.follow,
      kind: run.status,
      operation,
      run,
      timeoutMs: this.flags.timeout,
    });
  }
}

/** Base of the `preview` commands, which ask the app for a plan of their operation without starting it. */
export abstract class PreviewCommand extends LifecycleCommand<
  typeof PreviewCommand
> {
  public static override flags = { instance: associatedInstanceFlag };

  /** The operation the command previews. */
  protected abstract readonly operation: Operation;

  public async run() {
    const { operation } = this;
    const { command, noun, preview } = OPERATIONS[operation];
    const association = await this.readAssociation(operation, this.flags);

    if (!association) {
      return { kind: "already-unassociated" as const };
    }

    const outcome = await association.client[preview]({
      extensionId: association.extensionId,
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
        this.report(REFUSALS[outcome.kind](operation).message);

        return outcome;
      }

      case "not-installable": {
        return await this.reportInstalled(association, outcome);
      }

      case "in-progress": {
        this.report(
          outcome.run
            ? describeRun(operation, outcome.run)
            : REFUSALS[outcome.kind](operation).message,
        );

        return outcome;
      }

      default: {
        throw refusalError(operation, outcome);
      }
    }
  }
}
