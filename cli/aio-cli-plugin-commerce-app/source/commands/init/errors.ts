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

import { CommandError, EXIT_CODES } from "#lib/errors";

import { CONFIG_NAME } from "./config";

/**
 * Creates the error of `init` without a terminal when the answer that `flag` gives is missing.
 *
 * @param flag - The flag that gives the answer.
 * @param what - What the answer is, for the message.
 */
export function createMissingInputError(flag: string, what: string) {
  return new CommandError({
    code: "missing-input",
    exitCode: EXIT_CODES.USAGE,
    hint: `Pass ${flag}.`,
    message: `The project has no ${CONFIG_NAME}, and there is no terminal to ask for ${what}.`,
  });
}
