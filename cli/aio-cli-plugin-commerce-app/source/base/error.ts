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

/** The exit codes of the CLI conventions that the commands use. */
export const ExitCode = {
  Failed: 1,
  Usage: 2,
  NotFound: 3,
  NotReady: 4,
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
