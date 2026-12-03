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

import { CommerceSdkErrorBase } from "@adobe/aio-commerce-lib-core/error";

import type { CommerceSdkErrorBaseOptions } from "@adobe/aio-commerce-lib-core/error";
import type { LiteralUnion, ValueOf } from "type-fest";

/** The exit codes of the CLI conventions that the commands use. */
export const EXIT_CODES = {
  FAILED: 1,
  USAGE: 2,
  NOT_FOUND: 3,
  NOT_READY: 4,
  INTERRUPTED: 130,
} as const;

/** An exit code of {@link EXIT_CODES}. */
type ExitCodeValue = ValueOf<typeof EXIT_CODES>;

/**
 * The codes the plugin defines. A command error carries one of them, or a code that another service
 * sent, such as a CAMS refusal's.
 */
export type ErrorCode =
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
  | "workspace-not-selected"
  | "would-overwrite";

/** The fields of a {@link CommandError}. */
type CommandErrorOptions = {
  /**
   * Printed as `error.code` under `--json`: an {@link ErrorCode}, or a code another service sent.
   */
  code: LiteralUnion<ErrorCode, string>;
  /** What went wrong, for people. */
  message: string;
  /** What the user can do next, printed on its own line. */
  hint?: string;
  /** The exit code of the command, 1 by default. */
  exitCode?: ExitCodeValue;
};

/** An error a command reports to the user. The command exits with its `exitCode`. */
export class CommandError extends CommerceSdkErrorBase {
  /** Printed as `error.code` under `--json`. */
  public readonly code: string;
  /** What the user can do next. */
  public readonly hint?: string;
  /** The exit code of the command. */
  public readonly exitCode: ExitCodeValue;

  public constructor(
    { code, message, hint, exitCode = EXIT_CODES.FAILED }: CommandErrorOptions,
    options?: CommerceSdkErrorBaseOptions,
  ) {
    super(message, options);

    this.code = code;
    this.hint = hint;
    this.exitCode = exitCode;
  }
}
