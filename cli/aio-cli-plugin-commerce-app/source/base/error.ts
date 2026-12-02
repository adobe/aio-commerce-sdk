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
  Interrupted: 130,
} as const;

type ExitCodeValue = (typeof ExitCode)[keyof typeof ExitCode];

/** The codes the plugin defines, which the table in the README documents. */
type ErrorCode =
  | "aio-command-failed"
  | "association-incomplete"
  | "bundle-failed"
  | "cams-request-failed"
  | "cancelled"
  | "confirmation-required"
  | "encryption-key-invalid"
  | "encryption-key-not-set"
  | "hook-conflict"
  | "install-failed"
  | "instance-mismatch"
  | "invalid-app-config"
  | "invalid-extension-point-entry"
  | "invalid-instance-default"
  | "invalid-project-file"
  | "invalid-usage"
  | "lib-app-not-installed"
  | "lib-app-too-old"
  | "missing-input"
  | "not-associated"
  | "not-in-project"
  | "not-installable"
  | "not-logged-in"
  | "project-exists"
  | "run-failed"
  | "run-not-found"
  | "template-download-failed"
  | "template-incompatible"
  | "template-not-found"
  | "unexpected-error"
  | "upgrade-not-followed"
  | "workspace-not-selected"
  | "would-overwrite";

type CommandErrorOptions = {
  /** Printed as `error.code` under `--json`. A code that another service sent, such as a CAMS refusal's, passes through as `{ passthrough }`. */
  code: ErrorCode | { passthrough: string };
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
    this.code = typeof code === "string" ? code : code.passthrough;
    this.hint = hint;
    this.exitCode = exitCode;
  }
}

/** The `code` of an error that Node.js or a library threw, such as `ENOENT`. */
export function errorCode(error: unknown) {
  return error instanceof Error && "code" in error ? error.code : undefined;
}
