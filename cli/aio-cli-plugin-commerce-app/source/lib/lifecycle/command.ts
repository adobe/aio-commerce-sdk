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

import { createTokenReader } from "#lib/aio/auth";
import { associatedInstanceFlag } from "#lib/aio/instance";
import {
  ASSOCIATE_HINT,
  NOT_ASSOCIATED_MESSAGE,
  readAssociation,
} from "#lib/cams";
import { BaseCommand } from "#lib/command";
import { CommandError, EXIT_CODES } from "#lib/errors";
import { createProgress } from "#lib/lifecycle/progress";
import {
  adoptRunInProgress,
  describeRunInProgress,
  toRefusalError,
} from "#lib/lifecycle/refusals";
import {
  createRunFailedError,
  describeRun,
  describeRunEnd,
  followRun,
  OPERATIONS,
  readRun,
} from "#lib/lifecycle/run";
import { startWatcher } from "#lib/lifecycle/watcher";
import { value } from "#lib/output/style";

import type {
  ExtensionStatus,
  InProgressRefusal,
  InstallationPreviewOutcome,
  LifecycleOperation,
  NotInstallableRefusal,
  PlanPreview,
  RunStatus,
  UninstallationPreviewOutcome,
  UpgradeConflictRefusal,
  UpgradePreviewOutcome,
} from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";
import type { Association } from "#lib/cams";

/** A duration such as `90s`, `20m` or `1h`. */
const DURATION = /^(?<amount>\d+)(?<unit>[smh])$/u;

/** The milliseconds of each unit of a duration. */
const UNIT_MS = new Map([
  ["h", 3_600_000],
  ["m", 60_000],
  ["s", 1000],
]);

/**
 * Parses a duration such as `90s`, `20m` or `1h` into milliseconds.
 *
 * @param input - The duration as the user wrote it.
 *
 * @throws An {@link Error} If the duration is not a positive whole number followed by `s`, `m` or
 * `h`.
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

/** `--follow` and `--timeout` of a command that can follow a run. */
export const followFlags = {
  follow: Flags.boolean({
    description: "Follow the run until it succeeds or fails.",
  }),
  timeout: Flags.custom<number>({
    default: 300_000,
    defaultHelp: async () => "5m",
    description:
      "How long to follow the run before exiting with 4, such as 90s, 20m or 1h. The run keeps going.",
    helpValue: "<duration>",
    parse: async (input) => parseDuration(input),
  })(),
};

/** `--follow`, `--timeout` and `--instance` of a command that starts or shows a run. */
export const runFlags = { ...followFlags, instance: associatedInstanceFlag };

/** The punctuation that ends a sentence. */
const SENTENCE_END = /[.!?]$/u;

/** `--follow` and `--timeout`, as a command parsed them. */
type FollowOptions = { follow: boolean; timeout: number };

/** The statuses of an extension whose app is installed. */
const INSTALLED_STATUSES = new Set<ExtensionStatus>([
  "INSTALLED",
  "UPGRADE_AVAILABLE",
  "UPGRADE_SUCCEEDED",
  "UPGRADING",
]);

/**
 * Removes the association once the app is uninstalled. An association that is already gone counts
 * as removed.
 *
 * @param association - The association to remove.
 *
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

/** Base of the commands that start, read or follow lifecycle runs. */
export abstract class LifecycleCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  // Also keeps oclif's help inheriting `baseFlags`, which stops at the first class without statics.
  public static override enableJsonFlag = true;

  /**
   * Reads the association the command acts on, and keeps its instance for the hint of a CAMS
   * error about access to it.
   *
   * @param options - `instance` is the instance that `--instance` names, and `tokenTimeoutMs` how
   * long reading the access token may take, for a process that can't answer a login.
   *
   * @returns The association, or `null` when the workspace is not associated.
   * @throws A {@link CommandError} If the association names no instance, or `--instance` names
   * another one.
   */
  protected async findAssociation(
    options: { instance?: URL; tokenTimeoutMs?: number } = {},
  ) {
    const association = await readAssociation(
      createTokenReader(options.tokenTimeoutMs),
      options.instance,
    );

    this.instance = association?.instance;
    return association;
  }

  /**
   * Reads the association the command acts on, as {@link findAssociation} does, for a command that
   * needs one.
   *
   * @param instance - The instance that `--instance` names, when given.
   *
   * @throws A {@link CommandError} If the workspace is not associated, the association names no
   * instance, or `--instance` names another one.
   */
  protected async requireAssociation(instance?: URL) {
    const association = await this.findAssociation({ instance });

    if (!association) {
      throw new CommandError({
        code: "not-associated",
        hint: ASSOCIATE_HINT,
        message: NOT_ASSOCIATED_MESSAGE,
      });
    }

    return association;
  }

  /**
   * Ends the command with exit code 4 because the run did not end in time. It prints the run's
   * latest state, which is its status and the run under `--json`, and what to run to continue.
   *
   * @param run - The run's latest state.
   * @param message - What happened, for people.
   * @param hint - What to run to continue.
   */
  protected exitNotReady(run: RunStatus, message: string, hint: string): never {
    if (this.jsonEnabled()) {
      this.logJson({ kind: run.status, run });
    } else {
      this.output.stderrLog.warn(`${message}\n${hint}`);
    }

    return this.exit(EXIT_CODES.NOT_READY);
  }

  /**
   * Follows the run until it ends, with its progress for people.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to follow.
   * @param timeoutMs - How long to follow it.
   *
   * @returns The run that succeeded, or the latest state with `timedOut` when the timeout passed
   * first.
   * @throws A {@link CommandError} If the run failed, or reading it failed.
   */
  protected async followWithProgress(
    association: Association,
    operation: LifecycleOperation,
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
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   * @param run - The run to print or follow.
   * @param flags - `--follow` and `--timeout`.
   *
   * @returns The run, as it ended when the command followed it.
   * @throws A {@link CommandError} If the run failed.
   */
  protected async settleRun(
    association: Association,
    operation: LifecycleOperation,
    run: RunStatus,
    flags: FollowOptions,
  ) {
    const { command } = OPERATIONS[operation];
    const { log } = this.output;
    let settled = run;

    if (flags.follow) {
      const followed = await this.followWithProgress(
        association,
        operation,
        run,
        flags.timeout,
      );

      settled = followed.run;

      if (followed.timedOut) {
        this.exitNotReady(
          settled,
          `${describeRun(operation, settled)} The timeout passed before it ended.`,
          `Run \`${command} status ${settled.id} --follow\` to keep following it.`,
        );
      }
    }

    if (settled.status === "failed") {
      throw createRunFailedError(operation, settled);
    }

    if (settled.status === "succeeded") {
      log.success(describeRunEnd(operation, settled));
    } else {
      log.info(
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
   *
   * @throws A {@link CommandError} If the run failed, or no run of the operation is in progress.
   */
  protected async settleStart(
    association: Association,
    operation: LifecycleOperation,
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

    const watcherLog = startWatcher(operation, started, this.logger);

    if (!(flags.follow || isRunFinished(started))) {
      this.output.log.info.tight(
        watcherLog
          ? `A background process follows the run. Its log is ${watcherLog}.`
          : "Nothing follows the run in the background. Add --follow to wait for it.",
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

  /**
   * Prints a plan for review.
   *
   * @param preview - The preview with the plan.
   */
  protected reportPlan(preview: PlanPreview) {
    const { plan } = preview;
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
   * Checks that the app is installed after a `not-installable` refusal, which CAMS also answers for
   * an app in a state that allows no installation, such as a failed upgrade.
   *
   * @param association - The association whose app CAMS refused to install.
   * @param refusal - The `not-installable` refusal.
   *
   * @returns The `already-installed` result, with the app's status.
   * @throws A {@link CommandError} If the app is not installed.
   */
  protected async requireInstalled(
    association: Association,
    refusal: NotInstallableRefusal,
  ) {
    const { currentStatus } = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    if (!(currentStatus && INSTALLED_STATUSES.has(currentStatus))) {
      const message = refusal.message || "The app can't be installed.";
      // CAMS's message may lack the period before the sentence that follows it.
      const sentence = SENTENCE_END.test(message) ? message : `${message}.`;

      throw new CommandError({
        code: refusal.kind,
        hint: "Run `aio commerce app doctor` to see what the app needs.",
        message: `${sentence} Its status is ${currentStatus ?? "unknown"}.`,
      });
    }

    this.output.log.info(OPERATIONS.install.alreadyCurrent);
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

  public static override flags = runFlags;

  /**
   * Prints RUN-ID, else the newest run of the operation, and with `--follow` first follows it until
   * it ends.
   *
   * @param association - The association whose app runs the operation.
   * @param operation - The operation of the run.
   *
   * @returns The run's status as `kind`, and the run.
   * @throws A {@link CommandError} If there is no such run, or it failed.
   */
  protected async showRun(
    association: Association,
    operation: LifecycleOperation,
  ) {
    const run = await this.settleRun(
      association,
      operation,
      await readRun(association, operation, this.args["run-id"]),
      this.flags,
    );

    return { kind: run.status, run };
  }
}

/**
 * Base of the `preview` commands, which ask the app for a plan of their operation without starting
 * it.
 */
export abstract class PreviewCommand extends LifecycleCommand<
  typeof PreviewCommand
> {
  public static override flags = { instance: associatedInstanceFlag };

  /**
   * Prints what the app answered to a preview of the operation, and returns it as the command's
   * result.
   *
   * @param association - The association whose app previewed the operation.
   * @param operation - The operation previewed, whose command and noun the messages name.
   * @param outcome - The answer of the client's preview call for the operation.
   *
   * @throws A {@link CommandError} If CAMS refused the preview.
   */
  protected async reportPreview(
    association: Association,
    operation: LifecycleOperation,
    outcome:
      | InstallationPreviewOutcome
      | UninstallationPreviewOutcome
      | UpgradePreviewOutcome,
  ) {
    const { command, noun } = OPERATIONS[operation];
    const { log } = this.output;

    switch (outcome.kind) {
      case "planned": {
        this.reportPlan(outcome.preview);
        return outcome;
      }

      case "validated":
      case "no-plan": {
        log.info(
          `The app has no ${noun} plan. \`${command}\` starts the ${noun} without one.`,
        );

        return outcome;
      }

      case "already-current": {
        log.info(OPERATIONS[operation].alreadyCurrent ?? outcome.message);
        return outcome;
      }

      case "not-installable": {
        return await this.requireInstalled(association, outcome);
      }

      case "in-progress": {
        log.info(describeRunInProgress(outcome));
        return outcome;
      }

      default: {
        throw toRefusalError(operation, outcome);
      }
    }
  }
}
