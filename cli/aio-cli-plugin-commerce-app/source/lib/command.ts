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
import { Command, Errors, Flags, ux } from "@oclif/core";
import { Logger } from "tslog";

import { LOGIN_HINT } from "#lib/aio/auth";
import { ENCRYPTION_KEY_ENV_VAR } from "#lib/encryption";
import { CommandError, EXIT_CODES } from "#lib/errors";
import { createLog, silentLog } from "#lib/output/log";
import { enterProject } from "#lib/project";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";
import type { Config, Interfaces } from "@oclif/core";
import type { ILogObj } from "tslog";
import type { OutputStream } from "#lib/output/log";
import type { Output, OutputStreams } from "#lib/output/streams";

/** The flags of a command of type `T`, with the base flags. */
type CommandFlags<T extends typeof Command> = Interfaces.InferredFlags<
  (typeof BaseCommand)["baseFlags"] & T["flags"]
>;

/** The arguments of a command of type `T`. */
type CommandArgs<T extends typeof Command> = Interfaces.InferredArgs<T["args"]>;

/** The keys whose values the diagnostics logger masks. */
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

/** Creates the diagnostics logger. It writes to `stderr`, and only when `enabled`. */
function createLogger(enabled: boolean, stderr: OutputStream) {
  const logger = new Logger<ILogObj>({
    mask: { caseInsensitive: true, keys: SECRET_KEYS },
    type: "hidden",
  });

  if (enabled) {
    logger.attachTransport({
      format: "pretty",
      write: (_record, line) => {
        stderr.write(`${line}\n`);
      },
    });
  }

  return logger;
}

/** How to give the credential access to a Commerce instance of each deployment type. */
const COMMERCE_ACCESS_HINTS: Record<CommerceEnv, string> = {
  paas: "Create the credential's technical account as an admin user in the Commerce instance, with the permissions the app needs.",
  saas: "Add the Adobe Commerce as a Cloud Service API to the credential and assign it a profile for the Commerce instance.",
};

/**
 * What the user can do about a failed call to CAMS.
 *
 * @param error - The failed call's error.
 * @param commerceEnv - The deployment type of the instance the call was about, when known.
 */
function camsHint(
  error: CamsClientError,
  commerceEnv: CommerceEnv | undefined,
) {
  switch (error.code) {
    case "commerce-access-denied": {
      return commerceEnv
        ? COMMERCE_ACCESS_HINTS[commerceEnv]
        : `On PaaS: ${COMMERCE_ACCESS_HINTS.paas} On SaaS: ${COMMERCE_ACCESS_HINTS.saas}`;
    }

    case "invalid-token": {
      return LOGIN_HINT;
    }

    case "project-access-denied": {
      return "Add the I/O Management API to the workspace credential.";
    }

    default: {
      return error.retryable ? "Try again in a moment." : undefined;
    }
  }
}

/**
 * Turns any error into the {@link CommandError} that the command reports: the first one in the
 * error and its causes, else a failed call to CAMS with CAMS's code, else `unexpected-error`.
 *
 * @param error - What the command threw.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 */
export function toCommandError(error: unknown, commerceEnv?: CommerceEnv) {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (current instanceof CommandError) {
      return current;
    }
  }

  if (error instanceof CamsClientError) {
    return new CommandError(
      {
        code: error.code ?? "cams-request-failed",
        exitCode:
          error.status === HTTP_NOT_FOUND
            ? EXIT_CODES.NOT_FOUND
            : EXIT_CODES.FAILED,
        hint: camsHint(error, commerceEnv),
        message: error.message,
      },
      { cause: error },
    );
  }

  return new CommandError({
    code: "unexpected-error",
    message: stringifyError(error),
  });
}

/**
 * Base class of every command in the plugin. It parses the flags into `this.flags`, sets up the
 * diagnostics logger and turns any thrown error into the error output and exit code of the CLI
 * conventions.
 */
export abstract class BaseCommand<T extends typeof Command> extends Command {
  public static override baseFlags = {
    verbose: Flags.boolean({
      description: "Print diagnostics to stderr. Setting DEBUG does the same.",
      helpGroup: "GLOBAL",
    }),
  };

  /** Where the command writes everything it prints. */
  protected readonly output: Output;

  /** The parsed flags. */
  protected flags!: CommandFlags<T>;
  /** The parsed arguments. */
  protected args!: CommandArgs<T>;
  /** The diagnostics logger, which writes to stderr with `--verbose` or `DEBUG`. */
  protected logger!: Logger<ILogObj>;

  /** Whether the command runs in an app project, whose root becomes the working directory. */
  protected readonly requiresProject: boolean = true;

  /** The root of the app project the command runs in, which is also the working directory. */
  protected projectRoot!: string;

  /**
   * The Commerce instance the command acts on, set where the command reads its association or
   * selects an instance. A CAMS error about access to the instance tells what its deployment type
   * needs.
   */
  protected instance?: CommerceInstance;

  public constructor(
    argv: string[],
    config: Config,
    streams: OutputStreams = { stderr: process.stderr, stdout: process.stdout },
  ) {
    super(argv, config);

    this.output = {
      ...streams,
      log: this.jsonEnabled() ? silentLog : createLog(streams.stdout),
      stderrLog: createLog(streams.stderr),
    };
  }

  /**
   * Parses the flags and arguments and, for a command that requires a project, enters it.
   *
   * @throws A {@link CommandError} If the flags or arguments are invalid, or the command runs
   * outside an app project.
   */
  public override async init() {
    // oclif parses `--verbose` later; read it from argv now, as `jsonEnabled` does.
    this.logger = createLogger(
      this.argv.includes("--verbose") || Boolean(process.env.DEBUG),
      this.output.stderr,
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

      // oclif types what it parsed from `this.ctor` loosely; the flags and args are the ones of T.
      this.flags = flags as CommandFlags<T>;
      this.args = args as CommandArgs<T>;
    } catch (error) {
      throw new CommandError(
        {
          code: "invalid-usage",
          exitCode: EXIT_CODES.USAGE,
          message: stringifyError(error),
        },
        { cause: error },
      );
    }

    if (this.requiresProject) {
      this.projectRoot = await enterProject();
    }
  }

  /**
   * Prints the error as the conventions shape it, on stderr or as the `--json` document, and exits
   * with its exit code.
   *
   * @param error - What the command threw.
   */
  protected override catch(error: Error) {
    if (error instanceof Errors.ExitError) {
      throw error;
    }

    this.logger.debug(error);

    const { code, exitCode, hint, message } = toCommandError(
      error,
      this.instance?.env,
    );

    if (this.jsonEnabled()) {
      this.logJson({
        error: {
          code,
          message: stripVTControlCharacters(message),
          ...(hint && { hint: stripVTControlCharacters(hint) }),
        },
      });
    } else {
      this.output.stderrLog.error([message, hint].filter(Boolean).join("\n"));
    }

    return this.exit(exitCode);
  }

  /**
   * Prints the `--json` document on the command's stdout, as oclif does on the process's.
   *
   * @param json - The command's result or error, printed as indented JSON.
   */
  protected override logJson(json: unknown) {
    this.output.stdout.write(
      `${ux.colorizeJson(json, { pretty: true, theme: this.config.theme?.json })}\n`,
    );
  }
}
