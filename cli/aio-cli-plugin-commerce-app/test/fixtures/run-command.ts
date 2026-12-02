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

import { format, stripVTControlCharacters } from "node:util";

import { Errors, settings } from "@oclif/core";
import { vi } from "vitest";

const PLUGIN_ROOT = new URL("../..", import.meta.url).pathname;

// The tests load the command classes from source, so oclif must not look for a source path to transpile.
settings.enableAutoTranspile = false;

/** Runs `command` with `argv` and returns its exit code and what it wrote to stdout and stderr, without ANSI codes. */
export async function runCommand(
  command: { run: (argv: string[], root: string) => Promise<unknown> },
  argv: string[] = [],
) {
  const stdout: string[] = [];
  const stderr: string[] = [];

  // clack writes to the streams, oclif through `console`.
  /* oxlint-disable landmines/no-test-doubles -- captures the command's output */
  const spies = [
    vi
      .spyOn(process.stdout, "write")
      .mockImplementation((chunk) => stdout.push(String(chunk)) > 0),
    vi
      .spyOn(process.stderr, "write")
      .mockImplementation((chunk) => stderr.push(String(chunk)) > 0),
    vi.spyOn(console, "log").mockImplementation((...args) => {
      stdout.push(`${format(...args)}\n`);
    }),
    vi.spyOn(console, "error").mockImplementation((...args) => {
      stderr.push(`${format(...args)}\n`);
    }),
  ];
  /* oxlint-enable landmines/no-test-doubles */

  let exitCode = 0;

  try {
    await command.run(argv, PLUGIN_ROOT);
  } catch (error) {
    if (!(error instanceof Errors.ExitError)) {
      throw error;
    }

    exitCode = error.oclif.exit ?? 1;
  } finally {
    for (const spy of spies) {
      spy.mockRestore();
    }
  }

  return {
    exitCode,
    stderr: stripVTControlCharacters(stderr.join("")),
    stdout: stripVTControlCharacters(stdout.join("")),
  };
}
