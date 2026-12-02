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

import { execFile } from "node:child_process";

const TIMEOUT_MS = 120_000;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/**
 * Runs an `aio` command in `cwd` with `--no-telemetry` and returns what it printed to stdout. Its
 * stderr is dropped.
 * @throws If the command fails or takes longer than two minutes.
 */
export async function runAioProcess(args: string[], cwd: string) {
  // Without DEBUG and AIO_LOG_LEVEL, because aio's libraries then log tokens.
  const { AIO_LOG_LEVEL: _logLevel, DEBUG: _debug, ...env } = process.env;

  return await new Promise<string>((resolve, reject) => {
    execFile(
      "aio",
      // Without it, aio asks a user who never answered its telemetry question, and sends telemetry.
      [...args, "--no-telemetry"],
      {
        cwd,
        env,
        maxBuffer: MAX_OUTPUT_BYTES,
        shell: process.platform === "win32",
        timeout: TIMEOUT_MS,
      },
      (error, stdout) => {
        if (error === null) {
          resolve(stdout);
        } else {
          reject(error);
        }
      },
    );
  });
}
