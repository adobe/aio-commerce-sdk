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

import { stripVTControlCharacters } from "node:util";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { Command, Errors, Flags } from "@oclif/core";
import { Logger } from "tslog";

import { LOGIN_HINT } from "#aio/auth";
import { CommandError, ExitCode } from "#base/error";
import { log } from "#output/log";
import { ENCRYPTION_KEY_ENV_VAR } from "#project/encryption-key";
import { enterProject } from "#project/root";

import type { LogMessageOptions } from "@clack/prompts";
import type { Interfaces } from "@oclif/core";
import type { ILogObj } from "tslog";

type CommandFlags<T extends typeof Command> = Interfaces.InferredFlags<
  (typeof BaseCommand)["baseFlags"] & T["flags"]
>;

type CommandArgs<T extends typeof Command> = Interfaces.InferredArgs<T["args"]>;

const COMMERCE_ACCESS_HINTS = new Map([
  [
    "paas",
    "Create the credential's technical account as an admin user in the Commerce instance, with the permissions the app needs.",
  ],
  [
    "saas",
    "Add the Adobe Commerce as a Cloud Service API to the credential and assign it a profile for the Commerce instance.",
  ],
]);

const CAMS_HINTS = new Map([
  [
    "commerce-access-denied",
    "On SaaS, add the Adobe Commerce as a Cloud Service API to the credential and assign it a profile for the instance. On PaaS, create its technical account as an admin user in the instance.",
  ],
  ["invalid-token", LOGIN_HINT],
  [
    "project-access-denied",
    "Add the I/O Management API to the workspace credential.",
  ],
]);

/** The error of a failed call to CAMS. CAMS codes pass through, and a missing resource exits with 3. */
function fromCamsError(error: CamsClientError) {
  const accessHint =
    error.code === "commerce-access-denied" && error.commerceEnv !== undefined
      ? COMMERCE_ACCESS_HINTS.get(error.commerceEnv)
      : undefined;

  const hint =
    accessHint ??
    (error.code === undefined ? undefined : CAMS_HINTS.get(error.code)) ??
    (error.retryable ? "Try again in a moment." : undefined);

  return new CommandError(
    {
      code:
        error.code === undefined
          ? "cams-request-failed"
          : { passthrough: error.code },
      exitCode:
        error.status === HTTP_NOT_FOUND ? ExitCode.NotFound : ExitCode.Failed,
      hint,
      message: error.message,
    },
    { cause: error },
  );
}

const SECRET_KEYS = [
  "accessToken",
  "apiKey",
  "authorization",
  "clientSecret",
  "clientSecrets",
  "password",
  "token",
  ENCRYPTION_KEY_ENV_VAR,
];

/** Creates the diagnostics logger. It writes to stderr, and only when `enabled`. */
function createLogger(enabled: boolean) {
  const logger = new Logger<ILogObj>({
    mask: { caseInsensitive: true, keys: SECRET_KEYS },
    type: "hidden",
  });

  if (enabled) {
    logger.attachTransport({
      format: "pretty",
      write: (_record, line) => {
        process.stderr.write(`${line}\n`);
      },
    });
  }

  return logger;
}

/** Finds a {@link CommandError} in the error and its causes, else turns the first {@link CamsClientError} into one. */
function findKnownError(error: unknown) {
  const chain: Error[] = [];

  for (let current = error; current instanceof Error; current = current.cause) {
    chain.push(current);
  }

  const commandError = chain.find((item) => item instanceof CommandError);

  if (commandError) {
    return commandError;
  }

  const camsError = chain.find((item) => item instanceof CamsClientError);

  return camsError && fromCamsError(camsError);
}

/** Turns any error into the {@link CommandError} that the command reports. */
export function toCommandError(error: unknown) {
  const known = findKnownError(error);

  if (known) {
    return known;
  }

  return new CommandError({
    code: "unexpected-error",
    message: stringifyError(error),
  });
}

/**
 * Base class of every command in the plugin. It parses the flags into `this.flags`, sets up the
 * diagnostics logger and turns any thrown error into the error output and exit code of the CLI conventions.
 */
export abstract class BaseCommand<T extends typeof Command> extends Command {
  public static override baseFlags = {
    verbose: Flags.boolean({
      description: "Print diagnostics to stderr. Setting DEBUG does the same.",
      helpGroup: "GLOBAL",
    }),
  };

  /** Whether the command runs in an app project, whose root becomes the working directory. */
  public static requiresProject = true;

  protected flags!: CommandFlags<T>;
  protected args!: CommandArgs<T>;
  protected logger!: Logger<ILogObj>;

  /** The root of the app project the command runs in, which is also the working directory. Unset when the command doesn't require a project. */
  protected projectRoot!: string;

  public override async init() {
    // Read from argv, as oclif's `jsonEnabled` does, so `catch` can log a failed parse.
    this.logger = createLogger(
      this.argv.includes("--verbose") || Boolean(process.env.DEBUG),
    );

    await super.init();

    try {
      const { args, flags } = await this.parse({
        args: this.ctor.args,
        baseFlags: this.ctor.baseFlags,
        enableJsonFlag: this.ctor.enableJsonFlag,
        flags: this.ctor.flags,
        strict: this.ctor.strict,
      });

      // SAFETY: oclif parsed the flags of this.ctor, which are the ones of T.
      this.flags = flags as CommandFlags<T>;

      // SAFETY: oclif parsed the args of this.ctor, which are the ones of T.
      this.args = args as CommandArgs<T>;
    } catch (error) {
      throw new CommandError(
        {
          code: "invalid-usage",
          exitCode: ExitCode.Usage,
          message: stringifyError(error),
        },
        { cause: error },
      );
    }

    // SAFETY: every command of this plugin extends BaseCommand.
    if ((this.ctor as typeof BaseCommand).requiresProject) {
      this.projectRoot = enterProject();
    }
  }

  protected override catch(error: Error) {
    if (error instanceof Errors.ExitError) {
      throw error;
    }

    this.logger.debug(error);

    const commandError = toCommandError(error);

    if (this.jsonEnabled()) {
      this.logJson(this.toErrorJson(commandError));
    } else {
      const lines = [commandError.message, commandError.hint].filter(Boolean);

      log.error(lines.join("\n"), { output: process.stderr });
    }

    return this.exit(commandError.exitCode);
  }

  /** Prints a line for people, unless `--json` is on. */
  protected report(
    message: string,
    level: "info" | "success" | "warn" = "info",
    options?: LogMessageOptions,
  ) {
    if (!this.jsonEnabled()) {
      log[level](message, options);
    }
  }

  /**
   * Ends the command with exit code 4 because the operation did not finish in time. It prints the
   * latest state, which is the `result` under `--json`, and what to run to continue.
   */
  protected exitNotReady(result: object, message: string, hint: string): never {
    if (this.jsonEnabled()) {
      this.logJson(result);
    } else {
      log.warn(`${message}\n${hint}`, { output: process.stderr });
    }

    return this.exit(ExitCode.NotReady);
  }

  // biome-ignore lint/style/useThisInClassMethods: overrides oclif's instance method.
  protected override toErrorJson(error: unknown) {
    const { code, message, hint } = toCommandError(error);

    return {
      error: {
        code,
        message: stripVTControlCharacters(message),
        ...(hint && { hint: stripVTControlCharacters(hint) }),
      },
    };
  }
}
