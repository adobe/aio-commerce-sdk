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

type Style = Parameters<typeof styleText>[0];

/** Styles text for people, as the deprecated lib-app binary did. The text stays plain when stdout is not a terminal or `NO_COLOR` is set. */
export function style(format: Style, text: string) {
  return styleText(format, text);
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
