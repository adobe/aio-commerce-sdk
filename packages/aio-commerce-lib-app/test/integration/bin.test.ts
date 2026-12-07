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

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

const BIN = fileURLToPath(new URL("../../bin/cli.mjs", import.meta.url));

describe("bin/cli.mjs", () => {
  test.each([
    [[], 0],
    [["--help"], 0],
    [["init"], 1],
    [["generate", "all"], 1],
    [["hooks", "pre-app-build"], 1],
    [["hooks", "post-app-deploy"], 1],
    [["hooks", "postinstall"], 0],
    [["upgrade", "status", "run-1"], 1],
    [["upgrade", "watch", "commerce/extensibility/1", "run-1"], 1],
    [["unknown"], 1],
  ])("%j exits %d with the message on stderr only", (args, exitCode) => {
    const result = spawnSync(process.execPath, [BIN, ...args], {
      encoding: "utf-8",
    });

    expect(result.status).toBe(exitCode);
    expect(result.stdout).toBe("");
    expect(result.stderr).not.toBe("");
  });
});
