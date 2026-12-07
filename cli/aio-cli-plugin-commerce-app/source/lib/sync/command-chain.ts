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

/** What joins the commands of an `&&` command chain, such as a hook or a package script. */
export const COMMAND_SEPARATOR = " && ";

/**
 * Splits an `&&` command chain into its commands.
 *
 * @param chain - The command chain. An empty or missing chain has no commands.
 */
export function splitCommands(chain: string | undefined) {
  const trimmed = chain?.trim();
  return trimmed ? trimmed.split(COMMAND_SEPARATOR) : [];
}

/**
 * Appends a command to an `&&` command chain unless the chain has it.
 *
 * @param chain - The command chain.
 * @param command - The command to append.
 */
export function appendCommand(chain: string | undefined, command: string) {
  const commands = splitCommands(chain);

  return (commands.includes(command) ? commands : [...commands, command]).join(
    COMMAND_SEPARATOR,
  );
}
