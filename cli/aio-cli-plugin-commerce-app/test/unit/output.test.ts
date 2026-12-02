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

import { describe, expect, test } from "vitest";

import { createLog } from "#output/log";
import { wrapText } from "#output/style";
import { collect } from "#test/fixtures/run-command";

describe(wrapText, () => {
  test("wraps each line, keeps the indent and the trunk of a tree and cuts only a word longer than the line", () => {
    const text = [
      "Sync would change the files.",
      "  ├── one two three four",
      "  └── five six seven",
      "path/to/a/very/long/file.json",
    ].join("\n");

    expect(wrapText(text, 12).split("\n")).toEqual([
      "Sync would",
      "change the",
      "files.",
      "  ├── one",
      "  │   two",
      "  │   three",
      "  │   four",
      "  └── five",
      "      six",
      "      seven",
      "path/to/a/ve",
      "ry/long/file",
      ".json",
    ]);
  });
});

describe(createLog, () => {
  test("draws clack's empty guide line above a message, and none with the tight variant", () => {
    const output = collect();
    const log = createLog(output.stream);

    log.info("Read the config.");
    log.success.tight("Synced.");
    log.message("Changed:\n  └── package.json");

    expect(output.read().split("\n")).toEqual([
      "│",
      "●  Read the config.",
      "◆  Synced.",
      "│",
      "│  Changed:",
      "│    └── package.json",
      "",
    ]);
  });
});
