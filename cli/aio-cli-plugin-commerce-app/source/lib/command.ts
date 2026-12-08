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

import { CommandError, CommerceCommand } from "@adobe/aio-cli-lib-commerce";
import { instanceContext } from "@adobe/aio-cli-lib-commerce/output";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import { isHTTPError } from "ky";

import { ResolvedInstanceSchema, SOURCES } from "#lib/aio/instance";
import { CAMS_NAME } from "#lib/cams";
import { ENCRYPTION_KEY_ENV_VAR } from "#lib/encryption";
import { enterProject } from "#lib/project";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";

/** The plugin that brings the instance plugin, whose hooks resolve and bind instances. */
const COMMERCE_PLUGIN = "@adobe/aio-cli-plugin-commerce";

/**
 * Whether the credential has access to a Commerce instance of each deployment type, as a question,
 * and what to do when it doesn't.
 */
const COMMERCE_ACCESS = {
  paas: {
    fix: "create the technical account as an admin user in the Commerce instance, with the permissions the app needs.",
    question:
      "Is the workspace credential's technical account an admin user in the Commerce instance, with the permissions the app needs?",
  },
  saas: {
    fix: "add the API to the credential and assign it a profile for the Commerce instance.",
    question:
      "Does the workspace credential have the Adobe Commerce as a Cloud Service API, with a profile for the Commerce instance?",
  },
} as const;

/**
 * What the user can do about a failed call to CAMS: a hint, and the possible causes of a refusal
 * whose cause CAMS doesn't say, as questions.
 *
 * @param error - The failed call's error.
 * @param commerceEnv - The deployment type of the instance the call was about, when known.
 */
function camsGuidance(
  error: CamsClientError,
  commerceEnv: CommerceEnv | undefined,
) {
  switch (error.code) {
    // CAMS's access refusals don't say which access is missing, so each is only a guess.
    case "commerce-access-denied": {
      if (commerceEnv === undefined) {
        return {
          hint: `If not, on PaaS, ${COMMERCE_ACCESS.paas.fix} On SaaS, ${COMMERCE_ACCESS.saas.fix}`,
          possibleCauses: [
            `On PaaS: ${COMMERCE_ACCESS.paas.question}`,
            `On SaaS: ${COMMERCE_ACCESS.saas.question}`,
          ],
        };
      }

      const { fix, question } = COMMERCE_ACCESS[commerceEnv];
      return { hint: `If not, ${fix}`, possibleCauses: [question] };
    }

    case "invalid-token": {
      return {
        hint: "Log in again with `aio login`, then run the command again.",
      };
    }

    case "project-access-denied": {
      return {
        hint: "If not, add the I/O Management API to the workspace credential.",
        possibleCauses: [
          "Does the workspace credential have the I/O Management API?",
        ],
      };
    }

    default: {
      return { hint: error.retryable ? "Try again in a moment." : undefined };
    }
  }
}

/**
 * Turns a failed call to CAMS into the {@link CommandError} a command reports, with CAMS's code,
 * and with CAMS's own code and message in `details.service`.
 *
 * @param error - An error a command threw, or one of its causes.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 *
 * @returns The command error, or `undefined` when the error is not a failed call to CAMS.
 */
function toCamsCommandError(error: Error, commerceEnv?: CommerceEnv) {
  // ky's retry hook gets ky's own error, before the client reads CAMS's answer from it.
  if (isHTTPError(error)) {
    const { status, statusText } = error.response;
    return new CommandError(
      {
        code: "cams-request-failed",
        details: { service: { code: String(status), name: CAMS_NAME } },
        message: `The ${CAMS_NAME} answered with HTTP ${[status, statusText].filter(Boolean).join(" ")}`,
      },
      { cause: error },
    );
  }

  if (!(error instanceof CamsClientError)) {
    return;
  }

  return new CommandError(
    {
      code: error.code ?? "cams-request-failed",
      details: {
        service: { code: error.code, message: error.message, name: CAMS_NAME },
      },
      exit: error.status === HTTP_NOT_FOUND ? "not-found" : "failed",
      ...camsGuidance(error, commerceEnv),
      message: error.message,
      retryable: error.retryable,
    },
    { cause: error },
  );
}

/**
 * Turns any error into the {@link CommandError} that the command reports, as the base command
 * does: a command error, else a failed call to CAMS with CAMS's code, else `unexpected-error`.
 *
 * @param error - What the command threw.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 */
export function toCommandError(error: unknown, commerceEnv?: CommerceEnv) {
  return CommandError.from(error, (cause) =>
    toCamsCommandError(cause, commerceEnv),
  );
}

/**
 * Base class of every command in the plugin: the base command of every `aio commerce` plugin, run
 * from the root of the app project, which reports a failed call to CAMS with CAMS's code.
 */
export abstract class BaseCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  // oclif's manifest reads the static flags only down to the first class without own statics.
  public static override baseFlags = CommerceCommand.baseFlags;

  protected override readonly secretKeys = [ENCRYPTION_KEY_ENV_VAR];

  /** Whether the command runs in an app project, whose root becomes the working directory. */
  protected readonly requiresProject: boolean = true;

  /**
   * Whether the command needs the project's lib-app to start. A command that reports a missing
   * lib-app instead runs at the folder of the project's `package.json` without one.
   */
  protected readonly requiresLibApp: boolean = true;

  /** The root of the app project the command runs in, which is also the working directory. */
  protected projectRoot!: string;

  /**
   * The Commerce instance the command acts on, set where the command reads its association or
   * selects an instance. A CAMS error about access to the instance tells what its deployment type
   * needs.
   */
  protected instance?: CommerceInstance;

  protected override mapError = (error: Error) =>
    toCamsCommandError(error, this.instance?.env);

  /**
   * Parses the flags and arguments and, for a command that requires a project, enters it.
   *
   * @throws A {@link CommandError} If the flags or arguments are invalid, or the command runs
   * outside an app project.
   */
  public override async init() {
    await super.init();

    if (this.requiresProject) {
      this.projectRoot = await enterProject({
        withoutLibApp: !this.requiresLibApp,
      });
    }
  }

  /**
   * Resolves an instance with the instance plugin's `commerce:instance:resolve` hook: the one
   * `selector` names, else the one the `.aio` at the project's root names, else the saved default.
   *
   * @param selector - What `--instance` names: a base URL, a tenant id or an alias.
   * @param options - `checkOrg` whether a saved instance must belong to the organization selected
   * in aio.
   *
   * @returns The instance and where it came from, or `null` when none is saved.
   * @throws A {@link CommandError} If no plugin answers the hook, or the error the hook threw, such
   * as `org-mismatch` with `checkOrg`.
   */
  protected async resolveInstance(
    selector?: string,
    options: { checkOrg?: boolean } = {},
  ) {
    return parseOrThrow(
      ResolvedInstanceSchema,
      await this.runInstanceHook("commerce:instance:resolve", {
        checkOrg: options.checkOrg,
        root: this.projectRoot,
        selector,
      }),
    );
  }

  /**
   * Reads aio's token without starting a login and resolves the saved instance, for a command that
   * reports what it can't read instead of failing.
   *
   * @returns The two reads, both settled.
   */
  protected async readTokenAndInstance() {
    const reads = {
      saved: this.resolveInstance(),
      token: this.readToken({ login: false }),
    };
    // The reads end before a spinner starts, since nothing else may print while it spins.
    await Promise.allSettled([reads.saved, reads.token]);
    return reads;
  }

  /**
   * Resolves the instance as {@link resolveInstance} does without a selector, for a command that
   * acts on the association whatever the hook answers. When the hook fails, it warns with the
   * error's message and next steps instead.
   *
   * @returns The instance and where it came from, or `null` when none is saved or the hook failed.
   */
  protected async resolveInstanceOrWarn() {
    try {
      return await this.resolveInstance();
    } catch (error) {
      const { message, next } = toCommandError(error);
      this.output.log.warn(message);

      for (const step of next) {
        this.output.next(step);
      }

      return null;
    }
  }

  /**
   * Prints the instance the command acts on as context rows, with its name when the instance
   * plugin saved one and where it came from. It prints nothing when `--instance` named it.
   *
   * @param target - The instance, its name and where it came from.
   */
  protected printContext({
    baseUrl,
    name,
    source,
  }: {
    baseUrl: string;
    name?: string;
    source: keyof typeof SOURCES | "selector";
  }) {
    if (source !== "selector") {
      this.output.context(
        instanceContext({ baseUrl, name, source: SOURCES[source] }),
      );
    }
  }

  /**
   * Binds an instance to the `.aio` at the project's root with the instance plugin's
   * `commerce:instance:bind` hook, or clears that binding.
   *
   * @param baseUrl - The instance's base URL, or `null` to clear the binding.
   *
   * @throws A {@link CommandError} If no plugin answers the hook, or the error the hook threw, such
   * as `invalid-project-file` for a `.aio` that aio can't parse.
   */
  protected async bindInstance(baseUrl: string | null) {
    await this.runInstanceHook("commerce:instance:bind", {
      baseUrl,
      root: this.projectRoot,
    });
  }

  /**
   * Runs a hook of the instance plugin and returns what it answered.
   *
   * @param hook - The hook's name.
   * @param options - What the hook takes.
   *
   * @throws A {@link CommandError} `instance-plugin-missing` If no plugin answers the hook, or the
   * error the hook threw.
   */
  private async runInstanceHook(
    hook: string,
    options: Record<string, unknown>,
  ): Promise<unknown> {
    this.diagnostics.debug(`Running the ${hook} hook`, options);
    const { failures, successes } = await this.config.runHook(hook, options);
    const [failure] = failures;

    if (failure) {
      this.diagnostics.debug(
        `The ${hook} hook of ${failure.plugin.name} failed`,
      );
      throw failure.error;
    }

    const [success] = successes;

    if (!success) {
      throw new CommandError({
        code: "instance-plugin-missing",
        message: `No installed plugin answers ${hook}, which the aio commerce instance commands provide.`,
        next: [
          {
            command: ["aio", "plugins", "install", COMMERCE_PLUGIN],
            label: "Install them",
          },
        ],
      });
    }

    this.diagnostics.debug(
      `The ${hook} hook of ${success.plugin.name} answered`,
      {
        result: success.result,
      },
    );

    return success.result;
  }
}
