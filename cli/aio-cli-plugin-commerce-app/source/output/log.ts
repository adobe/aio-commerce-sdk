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

import { log as clackLog, unicodeOr } from "@clack/prompts";

import { formatMessage, style } from "#output/style";

type LogOptions = Parameters<typeof clackLog.info>[1];

function formatted(print: (message: string, options?: LogOptions) => void) {
  return (message: string, options?: LogOptions) =>
    print(formatMessage(message), options);
}

/** A message with a symbol of its own instead of the one clack's helper for that kind of line draws. */
function withSymbol(symbol: string) {
  return formatted((message, options) =>
    clackLog.message(message, { ...options, symbol }),
  );
}

/**
 * clack's `log`, with the `code` spans of each message styled by {@link formatMessage}. Info and
 * success lines draw consola's symbols, as the deprecated binaries did.
 */
export const log = {
  error: formatted(clackLog.error),
  info: withSymbol(style("cyan", unicodeOr("ℹ", "i"))),
  message: formatted(clackLog.message),
  step: formatted(clackLog.step),
  success: withSymbol(style("green", unicodeOr("✔", "+"))),
  warn: formatted(clackLog.warn),
};
