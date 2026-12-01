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

import { log } from "@clack/prompts";
import { Command, Flags } from "@oclif/core";

import { createLogger } from "#logger";

import type { Interfaces } from "@oclif/core";
import type { ILogObj, Logger } from "tslog";

type CommandFlags<T extends typeof Command> = Interfaces.InferredFlags<
  (typeof BaseCommand)["baseFlags"] & T["flags"]
>;

/** The exit codes of the CLI conventions that the commands use. */
const ExitCode = {
  Failed: 1,
  Usage: 2,
} as const;

type ExitCodeValue = (typeof ExitCode)[keyof typeof ExitCode];

type CommandErrorOptions = {
  /** Documented kebab-case code, printed as `error.code` under `--json`. */
  code: string;
  message: string;
  /** What the user can do next, printed on its own line. */
  hint?: string;
  exitCode?: ExitCodeValue;
};

/** An error a command reports to the user. The command exits with its `exitCode` (1 by default). */
export class CommandError extends Error {
  public readonly code: string;
  public readonly hint?: string;
  public readonly exitCode: ExitCodeValue;

  public constructor(
    { code, message, hint, exitCode = ExitCode.Failed }: CommandErrorOptions,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "CommandError";
    this.code = code;
    this.hint = hint;
    this.exitCode = exitCode;
  }
}

function toCommandError(error: unknown) {
  if (error instanceof CommandError) {
    return error;
  }

  return new CommandError({
    code: "unexpected-error",
    message: error instanceof Error ? error.message : String(error),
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

  protected flags!: CommandFlags<T>;
  protected logger!: Logger<ILogObj>;

  public override async init() {
    // Read from argv, as oclif's `jsonEnabled` does, so `catch` can log a failed parse.
    this.logger = createLogger(
      this.argv.includes("--verbose") || Boolean(process.env.DEBUG),
    );

    await super.init();

    try {
      const { flags } = await this.parse({
        args: this.ctor.args,
        baseFlags: this.ctor.baseFlags,
        enableJsonFlag: this.ctor.enableJsonFlag,
        flags: this.ctor.flags,
        strict: this.ctor.strict,
      });

      this.flags = flags as CommandFlags<T>;
    } catch (error) {
      throw new CommandError(
        {
          code: "invalid-usage",
          exitCode: ExitCode.Usage,
          message: error instanceof Error ? error.message : String(error),
        },
        { cause: error },
      );
    }
  }

  protected override catch(error: Error) {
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

  // biome-ignore lint/style/useThisInClassMethods: overrides oclif's instance method.
  protected override toErrorJson(error: unknown) {
    const { code, message, hint } = toCommandError(error);
    return { error: { code, message, ...(hint ? { hint } : {}) } };
  }
}
