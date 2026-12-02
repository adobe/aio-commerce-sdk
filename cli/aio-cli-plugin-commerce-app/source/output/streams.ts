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

import type { Writable } from "node:stream";
import type { createLog } from "#output/log";

/** A stream a command writes to. A terminal sets `isTTY` and `columns`. */
export type OutputStream = Writable & {
  columns?: number;
  isTTY?: boolean;
};

/** The streams a command writes to, which are the process's unless a test passes its own. */
export type OutputStreams = { stderr: OutputStream; stdout: OutputStream };

/**
 * Everything a command writes goes through its output: the messages and prompts for people and
 * the `--json` document on stdout; the error, how the command stopped and the diagnostics on stderr.
 */
export type Output = OutputStreams & {
  /** Messages for people, on stdout. */
  log: ReturnType<typeof createLog>;

  /** Messages about how the command ended, such as its error, on stderr. */
  stderrLog: ReturnType<typeof createLog>;
};

/** Whether someone watches the output: stdout is a terminal and `CI` is unset. */
export function isLiveTerminal(output: Output) {
  return output.stdout.isTTY === true && !process.env.CI;
}
