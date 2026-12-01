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

const STDERR = 2;

/**
 * Runs a package manager command in `cwd`. Its output goes to stderr, so stdout keeps only what
 * the command prints.
 *
 * @returns Whether the command succeeded.
 */
export function runPackageManagerProcess(
  command: string,
  args: string[],
  cwd: string,
) {
  const result = spawnSync(command, args, {
    cwd,
    shell: process.platform === "win32",
    stdio: ["ignore", STDERR, STDERR],
  });

  return !result.error && result.status === 0;
}
