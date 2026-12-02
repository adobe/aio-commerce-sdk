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

/** The environment of a child process: this one's, without `AIO_LOG_LEVEL` and `DEBUG`, which make aio's libraries log tokens. */
export function childEnv() {
  const { AIO_LOG_LEVEL: _logLevel, DEBUG: _debug, ...env } = process.env;

  return env;
}

/**
 * Runs a command in `cwd` with the {@link childEnv}, and resolves when it exits with 0.
 *
 * @param options.output - `capture` resolves with what the command printed to stdout and drops its
 * stderr; `stderr` sends all of its output to this process's stderr, so stdout keeps only what the
 * plugin prints.
 * @param options.timeoutMs - How long the command may run before it is killed.
 * @throws An error whose `code` is the exit code or the signal, if the command fails or can't start.
 */
export async function run(
  command: string,
  args: string[],
  options: { cwd: string; output: "capture" | "stderr"; timeoutMs?: number },
) {
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: childEnv(),
    shell: process.platform === "win32",
    stdio:
      options.output === "capture"
        ? ["ignore", "pipe", "ignore"]
        : ["ignore", STDERR, STDERR],
    timeout: options.timeoutMs,
  });

  let stdout = "";

  child.stdout?.setEncoding("utf-8").on("data", (chunk: string) => {
    stdout += chunk;
  });

  return await new Promise<string>((resolve, reject) => {
    child.once("error", reject);

    child.once("close", (code, signal) => {
      if (code === 0) {
        resolve(stdout);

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
