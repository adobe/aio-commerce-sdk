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

import { formatMessage, wrapText } from "#output/style";

import type { LogMessageOptions } from "@clack/prompts";
import type { OutputStream } from "#output/streams";

/** The columns of the symbol or guide and the two spaces that clack draws before each line of a message. */
const PREFIX_WIDTH = 3;

/**
 * clack's `log` on `stream`, with `code` spans styled by {@link formatMessage} and, on a terminal,
 * messages wrapped to its width. A message gets clack's empty guide line above it, and the `tight`
 * variant of each level, such as `log.info.tight`, draws it right below the previous one.
 */
export function createLog(stream: OutputStream) {
  const formatted = (
    print: (message: string, options: LogMessageOptions) => void,
  ) => {
    const write = (message: string, spacing?: number) => {
      // clack doesn't wrap messages, and the terminal wraps them at column 0, under the guide line.
      const text = stream.isTTY
        ? wrapText(
            formatMessage(message),
            (stream.columns ?? 80) - PREFIX_WIDTH,
          )
        : formatMessage(message);

      print(text, { output: stream, spacing });
    };

    return Object.assign((message: string) => write(message), {
      tight: (message: string) => write(message, 0),
    });
  };

  return {
    error: formatted(clackLog.error),
    info: formatted(clackLog.info),
    message: formatted(clackLog.message),
    step: formatted(clackLog.step),
    success: formatted(clackLog.success),
    warn: formatted(clackLog.warn),
  };
}
