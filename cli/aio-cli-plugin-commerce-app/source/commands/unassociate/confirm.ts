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

import { confirm } from "@clack/prompts";

import { CommandError, EXIT_CODES } from "#lib/errors";
import { answerOrExit, canPrompt } from "#lib/output/prompts";

import type { Output } from "#lib/output/streams";

/**
 * Asks the user to confirm a destructive step, unless `-y` already did.
 *
 * @param options - The question, how to check the step before confirming it with `-y`, whether `-y`
 * is set, and the command's output and `--json`.
 * @throws A {@link CommandError} If the command can't prompt and `-y` is missing, or the user
 * declines.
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

  if (options.jsonEnabled || !canPrompt(options.output)) {
    throw new CommandError({
      code: "confirmation-required",
      exitCode: EXIT_CODES.USAGE,
      hint: options.hint,
      message:
        "This step needs a confirmation, and there is no terminal to ask in.",
    });
  }

  const answer = answerOrExit(
    await confirm({ message: options.message, output: options.output.stdout }),
  );

  if (!answer) {
    throw new CommandError({
      code: "cancelled",
      message: "Nothing changed.",
    });
  }
}
