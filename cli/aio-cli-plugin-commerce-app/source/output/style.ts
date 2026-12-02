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

import { styleText } from "node:util";

import { unicodeOr } from "@clack/prompts";
import { wrapAnsi } from "fast-wrap-ansi";

import type { RUN_STATUSES } from "@aio-commerce-sdk/cams-client";

type Style = Parameters<typeof styleText>[0];

/** A value people may copy, such as an id, a version, an environment variable or a config key. */
export function value(text: string) {
  return styleText("cyan", text);
}

type RunStatusValue = (typeof RUN_STATUSES)[number];

/** The color and the symbol of each status of a run or step. */
export const RUN_STATUS_STYLES: Record<
  RunStatusValue,
  { style: Style; symbol: string }
> = {
  failed: { style: "redBright", symbol: unicodeOr("✖", "x") },
  "in-progress": { style: "yellow", symbol: unicodeOr("◐", "~") },
  pending: { style: "yellow", symbol: unicodeOr("○", "-") },
  succeeded: { style: "greenBright", symbol: unicodeOr("✔", "+") },
};

/** The status of a run or step: yellow while it runs, green when it succeeded and red when it failed. */
export function runStatus(status: RunStatusValue, text: string = status) {
  return styleText(RUN_STATUS_STYLES[status].style, text);
}

const CODE_SPAN = /`(?<code>[^`]+)`/gu;

/**
 * Shows each `code` span of a message, such as a command, in cyan without its backticks, as consola
 * did for the deprecated binaries. Without colors the backticks stay, so the span still stands out.
 */
export function formatMessage(message: string) {
  return message.replace(CODE_SPAN, (span, code: string) => {
    const styled = value(code);
    return styled === code ? span : styled;
  });
}

/** A list of items as indented bullets, one per line. */
export function formatList(items: string[]) {
  return items.map((item) => `  - ${item}`).join("\n");
}

/** The indent of a line, and the `- ` of a list item. */
const HANGING_INDENT = /^\s*(?:- )?/u;

/** Wraps each line of `text` to `width` columns, below the text past its indent and the `- ` of a list item, and cuts only a word longer than the line. */
export function wrapText(text: string, width: number) {
  return text
    .split("\n")
    .flatMap((line) => {
      const indent = HANGING_INDENT.exec(line)?.[0] ?? "";
      const [first, ...rest] = wrapAnsi(
        line.slice(indent.length),
        width - indent.length,
        { hard: true },
      ).split("\n");

      return [
        `${indent}${first}`,
        ...rest.map((continued) => `${" ".repeat(indent.length)}${continued}`),
      ];
    })
    .join("\n");
}
