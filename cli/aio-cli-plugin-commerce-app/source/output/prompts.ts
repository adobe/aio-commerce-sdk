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

import { confirm, isCancel } from "@clack/prompts";
import { Errors } from "@oclif/core";

import { CommandError, ExitCode } from "#base/error";
import { isLiveTerminal } from "#output/streams";

import type { Output } from "#output/streams";

/** Whether the command may prompt: stdin is a terminal too, on a {@link isLiveTerminal live terminal}, and `--json` is off. */
export function canPrompt(output: Output, jsonEnabled: boolean) {
  return process.stdin.isTTY === true && isLiveTerminal(output) && !jsonEnabled;
}

/** Ends the command with exit code 130 when the user cancelled a prompt with Ctrl-C, else returns the answer. */
export function answered<T>(answer: T) {
  if (isCancel(answer)) {
    return Errors.exit(ExitCode.Interrupted);
  }

  // SAFETY: a clack prompt returns its answer or the cancel symbol, which isCancel caught above.
  return answer as Exclude<T, symbol>;
}

/**
 * Asks the user to confirm a destructive step, unless `-y` already did.
 * @throws A {@link CommandError} If the command can't prompt and `-y` is missing, or the user declines.
 */
export async function confirmStep(options: {
  /** How to check the step before confirming it with `-y`. */
  hint: string;
  jsonEnabled: boolean;
  message: string;
  output: Output;
  yes: boolean;
}) {
  if (options.yes) {
    return;
  }

  if (!canPrompt(options.output, options.jsonEnabled)) {
    throw new CommandError({
      code: "confirmation-required",
      exitCode: ExitCode.Usage,
      hint: options.hint,
      message:
        "This step needs a confirmation, and there is no terminal to ask in.",
    });
  }

  const answer = answered(
    await confirm({ message: options.message, output: options.output.stdout }),
  );

  if (!answer) {
    throw new CommandError({
      code: "cancelled",
      message: "Nothing changed.",
    });
  }
}
