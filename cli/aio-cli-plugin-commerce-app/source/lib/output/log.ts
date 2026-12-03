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

import { log as clackLog } from "@clack/prompts";

import { formatMessage, wrapText } from "#lib/output/style";

import type { Writable } from "node:stream";
import type { LogMessageOptions } from "@clack/prompts";

/** A stream a command writes to. A terminal sets `isTTY` and `columns`. */
export type OutputStream = Writable & {
  columns?: number;
  isTTY?: boolean;
};

/**
 * The columns of the symbol or guide and the two spaces that clack draws before each line of a
 * message.
 */
const PREFIX_WIDTH = 3;

/**
 * clack's `log` on `stream`, with `code` spans styled by {@link formatMessage} and, on a terminal,
 * messages wrapped to its width. A message gets clack's empty guide line above it, and the `tight`
 * variant of each level, such as `log.info.tight`, draws it right below the previous one.
 *
 * @param stream - The stream to write to.
 */
export function createLog(stream: OutputStream) {
  const write = (
    print: (message: string, options: LogMessageOptions) => void,
    message: string,
    tight: boolean,
  ) => {
    // clack doesn't wrap messages, and the terminal wraps them at column 0, under the guide line.
    const text = stream.isTTY
      ? wrapText(formatMessage(message), (stream.columns ?? 80) - PREFIX_WIDTH)
      : formatMessage(message);

    print(text, { output: stream, spacing: tight ? 0 : undefined });
  };

  const level = (
    print: (message: string, options: LogMessageOptions) => void,
  ) =>
    Object.assign((message: string) => write(print, message, false), {
      tight: (message: string) => write(print, message, true),
    });

  return {
    error: level(clackLog.error),
    info: level(clackLog.info),
    message: level(clackLog.message),
    step: level(clackLog.step),
    success: level(clackLog.success),
    warn: level(clackLog.warn),
  };
}

/** The log of a command: one function per level, each with a `tight` variant. */
export type Log = ReturnType<typeof createLog>;

/** A log level that prints nothing. */
const quiet = Object.assign(() => undefined, { tight: () => undefined });

/** The log of a command with `--json`, whose stdout holds only the JSON document. */
export const silentLog: Log = {
  error: quiet,
  info: quiet,
  message: quiet,
  step: quiet,
  success: quiet,
  warn: quiet,
};
