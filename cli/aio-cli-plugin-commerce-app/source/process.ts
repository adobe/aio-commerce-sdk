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

import { spawn } from "node:child_process";

const STDERR = 2;

/** This process's environment without `AIO_LOG_LEVEL` and `DEBUG`, for a child process. */
export function childEnv() {
  // aio's libraries log tokens at those levels.
  const { AIO_LOG_LEVEL: _logLevel, DEBUG: _debug, ...env } = process.env;
  return env;
}

/**
 * Runs a command in `cwd` with the {@link childEnv}, with all of its output on this process's
 * stderr, so stdout keeps only what the plugin prints.
 *
 * @param command - The program to run.
 * @param args - Its arguments.
 * @param cwd - The folder it runs in.
 * @throws An error whose `code` is the exit code or the signal if the command fails, or Node's
 * error if it can't start.
 */
export async function run(command: string, args: string[], cwd: string) {
  const child = spawn(command, args, {
    cwd,
    env: childEnv(),
    shell: process.platform === "win32",
    stdio: ["ignore", STDERR, STDERR],
  });

  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(
        Object.assign(
          new Error(`\`${command}\` exited with ${code ?? signal}.`),
          { code: code ?? signal },
        ),
      );
    });
  });
}
