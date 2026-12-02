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

import type { RunStatus } from "@aio-commerce-sdk/cams-client";

/** A style of `styleText`. */
type Style = Parameters<typeof styleText>[0];

/** A value people may copy, such as an id, a version, an environment variable or a config key. */
export function value(text: string) {
  return styleText("cyan", text);
}

/** The color and the symbol of each status of a run or step. */
const RUN_STATUS_STYLES: Record<
  RunStatus["status"],
  { style: Style; symbol: string }
> = {
  failed: { style: "redBright", symbol: unicodeOr("✖", "x") },
  "in-progress": { style: "yellow", symbol: unicodeOr("◐", "~") },
  pending: { style: "yellow", symbol: unicodeOr("○", "-") },
  succeeded: { style: "greenBright", symbol: unicodeOr("✔", "+") },
};

/** The status of a run or step: yellow while it runs, green when it succeeded and red when it failed. */
export function runStatus(status: RunStatus["status"], text: string = status) {
  return styleText(RUN_STATUS_STYLES[status].style, text);
}

/** The symbol of a run or step's status, in the status's color. */
export function runStatusSymbol(status: RunStatus["status"]) {
  return runStatus(status, RUN_STATUS_STYLES[status].symbol);
}

/** A `code` span of a message. */
const CODE_SPAN = /`(?<code>[^`]+)`/gu;

/**
 * Shows each `code` span of a message, such as a command, in cyan without its backticks. Without
 * colors the backticks stay.
 */
export function formatMessage(message: string) {
  return message.replace(CODE_SPAN, (span, code: string) => {
    const styled = value(code);
    return styled === code ? span : styled;
  });
}

/** A list of items drawn as the branches of a tree, one per line. */
export function formatTree(items: string[]) {
  return items
    .map(
      (item, index) =>
        `  ${index === items.length - 1 ? "└──" : "├──"} ${item}`,
    )
    .join("\n");
}

/** The branches that {@link formatTree} draws. */
const BRANCHES = ["├── ", "└── "];

/**
 * Wraps each line of `text` to `width` columns, below the text past its indent and the branch of a
 * tree item, and cuts only a word longer than the line. A wrapped branch keeps the trunk of the
 * tree going when more branches follow.
 */
export function wrapText(text: string, width: number) {
  return text
    .split("\n")
    .flatMap((line) => {
      const indent = line.slice(0, line.length - line.trimStart().length);
      const branch =
        BRANCHES.find((start) => line.startsWith(start, indent.length)) ?? "";
      const prefix = `${indent}${branch}`;
      const continuation = `${indent}${branch.startsWith("├") ? "│   " : " ".repeat(branch.length)}`;

      const [first, ...rest] = wrapAnsi(
        line.slice(prefix.length),
        width - prefix.length,
        { hard: true },
      ).split("\n");

      return [
        `${prefix}${first}`,
        ...rest.map((continued) => `${continuation}${continued}`),
      ];
    })
    .join("\n");
}
