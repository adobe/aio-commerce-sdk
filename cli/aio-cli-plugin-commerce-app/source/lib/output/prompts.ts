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

import { isCancel } from "@clack/prompts";
import { Errors } from "@oclif/core";

import { EXIT_CODES } from "#lib/errors";
import { isLiveTerminal } from "#lib/output/streams";

import type { CANCEL_SYMBOL } from "@clack/prompts";
import type { Output } from "#lib/output/streams";

/**
 * Whether the command may prompt: stdin is a terminal too, on a {@link isLiveTerminal live
 * terminal}.
 *
 * @param output - The command's output.
 */
export function canPrompt(output: Output) {
  return process.stdin.isTTY === true && isLiveTerminal(output);
}

/**
 * Ends the command with exit code 130 when the user cancelled a prompt with Ctrl-C, else returns
 * the answer.
 *
 * @param answer - What the prompt returned.
 */
export function answerOrExit<T>(answer: T | typeof CANCEL_SYMBOL) {
  if (isCancel(answer)) {
    return Errors.exit(EXIT_CODES.INTERRUPTED);
  }

  return answer;
}
