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

import { wrapAnsi } from "fast-wrap-ansi";

import type { RunStatus } from "@aio-commerce-sdk/cams-client";

type Style = Parameters<typeof styleText>[0];

/** Styles text for people, as the deprecated lib-app binary did. The text stays plain when stdout is not a terminal or `NO_COLOR` is set. */
export function style(format: Style, text: string) {
  return styleText(format, text);
}

/** A value people may copy, such as an id, a version, an environment variable or a config key. */
export function value(text: string) {
  return style("cyan", text);
}

const STATUS_STYLES: Record<RunStatus["status"], Style> = {
  failed: "redBright",
  "in-progress": "yellow",
  pending: "yellow",
  succeeded: "greenBright",
};

/** The status of a run or step: yellow while it runs, green when it succeeded and red when it failed. */
export function runStatus(status: RunStatus["status"], text: string = status) {
  return style(STATUS_STYLES[status], text);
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

/** A list of items drawn as the branches of a tree, one per line. */
export function formatTree(items: string[]) {
  return items
    .map(
      (item, index) => `  ${index === items.length - 1 ? "└─" : "├─"} ${item}`,
    )
    .join("\n");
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
