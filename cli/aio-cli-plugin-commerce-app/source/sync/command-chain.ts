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

/** What joins the commands of a hook or a `package.json` script. */
export const COMMAND_SEPARATOR = " && ";

/** The commands of a chain, or none when it isn't a non-empty string. */
export function splitCommands(chain: unknown) {
  return typeof chain === "string" && chain.trim()
    ? chain.trim().split(COMMAND_SEPARATOR)
    : [];
}

/** Appends a command to a chain, unless the chain already runs it. */
export function appendCommand(chain: unknown, command: string) {
  const commands = splitCommands(chain);

  return (commands.includes(command) ? commands : [...commands, command]).join(
    COMMAND_SEPARATOR,
  );
}
