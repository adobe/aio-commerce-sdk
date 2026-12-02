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

import { WriteStream } from "node:tty";

import { log as clackLog } from "@clack/prompts";

import { formatMessage, wrapText } from "#output/style";

import type { LogMessageOptions } from "@clack/prompts";

/** The columns of the symbol or guide and the two spaces that clack draws before each line of a message. */
const PREFIX_WIDTH = 3;

let previousSingleLine = false;

/** Gives the next message clack's spacing again, for when something other than `log` draws, such as a prompt or a spinner. */
export function resetLogSpacing() {
  previousSingleLine = false;
}

function formatted(
  print: (message: string, options?: LogMessageOptions) => void,
) {
  return (message: string, options: LogMessageOptions = {}) => {
    const output = options.output ?? process.stdout;

    // clack doesn't wrap messages, and the terminal wraps them at column 0, under the guide line.
    const text =
      output instanceof WriteStream && output.isTTY
        ? wrapText(formatMessage(message), output.columns - PREFIX_WIDTH)
        : formatMessage(message);

    const singleLine = !text.includes("\n");

    print(text, {
      spacing: previousSingleLine && singleLine ? 0 : undefined,
      ...options,
    });

    previousSingleLine = singleLine;
  };
}

/** clack's `log`, with `code` spans styled by {@link formatMessage}, messages wrapped to the terminal's width and no empty line between two messages of one line. */
export const log = {
  error: formatted(clackLog.error),
  info: formatted(clackLog.info),
  message: formatted(clackLog.message),
  step: formatted(clackLog.step),
  success: formatted(clackLog.success),
  warn: formatted(clackLog.warn),
};
