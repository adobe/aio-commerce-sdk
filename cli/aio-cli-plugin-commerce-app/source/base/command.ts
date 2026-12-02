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
import { Command, Errors, Flags, ux } from "@oclif/core";
import { Logger } from "tslog";

import { CommandError, ExitCode } from "#base/error";
import { createLog } from "#output/log";
import { ENCRYPTION_KEY_ENV_VAR } from "#project/encryption-key";
import { enterProject } from "#project/root";

import type { Config, Interfaces } from "@oclif/core";
import type { ILogObj } from "tslog";
import type { LogOptions } from "#output/log";
import type { Output, OutputStream, OutputStreams } from "#output/streams";

type CommandFlags<T extends typeof Command> = Interfaces.InferredFlags<
  (typeof BaseCommand)["baseFlags"] & T["flags"]
>;

type CommandArgs<T extends typeof Command> = Interfaces.InferredArgs<T["args"]>;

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

/** Turns any error into the {@link CommandError} that the command reports: the first one in the error and its causes, else `unexpected-error`. */
export function toCommandError(error: unknown) {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (current instanceof CommandError) {
      return current;
    }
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

  /** Where the command writes everything it prints. */
  protected readonly output: Output;

  protected flags!: CommandFlags<T>;
  protected args!: CommandArgs<T>;
  protected logger!: Logger<ILogObj>;

  /** The root of the app project the command runs in, which is also the working directory. Unset when the command doesn't require a project. */
  protected projectRoot!: string;

  public constructor(
    argv: string[],
    config: Config,
    streams: OutputStreams = { stderr: process.stderr, stdout: process.stdout },
  ) {
    super(argv, config);

    this.output = {
      ...streams,
      log: createLog(streams.stdout),
      stderrLog: createLog(streams.stderr),
    };
  }

  public override async init() {
    // Read from argv, as oclif's `jsonEnabled` does, so `catch` can log a failed parse.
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
      this.projectRoot = await enterProject();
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

      this.output.stderrLog.error(lines.join("\n"));
    }

    return this.exit(commandError.exitCode);
  }

  /** Prints the `--json` document on the command's stdout, as oclif does on the process's. */
  protected override logJson(json: unknown) {
    this.output.stdout.write(
      `${ux.colorizeJson(json, { pretty: true, theme: this.config.theme?.json })}\n`,
    );
  }

  /** Prints a line for people, unless `--json` is on. */
  protected report(
    message: string,
    level: "info" | "success" | "warn" = "info",
    options?: LogOptions,
  ) {
    if (!this.jsonEnabled()) {
      this.output.log[level](message, options);
    }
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
