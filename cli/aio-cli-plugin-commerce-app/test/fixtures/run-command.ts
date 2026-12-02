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

import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { format, stripVTControlCharacters } from "node:util";

import { Config, Errors, settings } from "@oclif/core";
import { expect, vi } from "vitest";

import type { Command } from "@oclif/core";
import type { OutputStreams } from "#lib/output/streams";

const PLUGIN_ROOT = fileURLToPath(new URL("../..", import.meta.url));

// The tests load the command classes from source, so oclif must not look for a source path to transpile.
settings.enableAutoTranspile = false;

// `run` is abstract on oclif's `Command`: the intersection says the class implements it, so a test
// class can extend it.
/** A command of the plugin, which the base command builds with the streams it writes to. */
type CommandClass = new (
  argv: string[],
  config: Config,
  streams: OutputStreams,
) => Command & { run: () => Promise<unknown> };

/** A stream that keeps what is written to it, and `read` gives it back without ANSI codes. */
export function collect() {
  const chunks: string[] = [];
  const stream = new Writable({
    decodeStrings: false,
    write(chunk, _encoding, done) {
      chunks.push(String(chunk));
      done();
    },
  });

  return { read: () => stripVTControlCharacters(chunks.join("")), stream };
}

/**
 * Runs `command` with `argv` on streams of its own, and returns its exit code and what it wrote to
 * stdout and stderr, without ANSI codes.
 *
 * Fails the test when the plugin itself writes to the process's streams or the console instead.
 * Child processes, such as npm, write to the file descriptors directly, so the check doesn't see
 * them.
 */
export async function runCommand(command: CommandClass, argv: string[] = []) {
  const stdout = collect();
  const stderr = collect();
  const config = await Config.load(PLUGIN_ROOT);

  // `_run` runs a command as oclif does (`init`, `run`, `catch` and `finally`), and it is protected.
  class TestCommand extends command {
    public runInTest() {
      return this._run();
    }
  }

  // The spies only watch: the process's streams still get what is written to them.
  // Vitest's console doesn't write through the process's streams, so it is watched too.
  const leaks = [
    vi.spyOn(process.stdout, "write"),
    vi.spyOn(process.stderr, "write"),
    ...(["debug", "error", "info", "log", "trace", "warn"] as const).map(
      (method) => vi.spyOn(console, method),
    ),
  ];

  let exitCode = 0;
  let leaked: string[] = [];

  try {
    await new TestCommand(argv, config, {
      stderr: stderr.stream,
      stdout: stdout.stream,
    }).runInTest();
  } catch (error) {
    if (!(error instanceof Errors.ExitError)) {
      throw error;
    }

    exitCode = error.oclif.exit ?? 1;
  } finally {
    leaked = leaks.flatMap((spy) =>
      spy.mock.calls.map((args) => format(...args)),
    );

    for (const spy of leaks) {
      spy.mockRestore();
    }
  }

  expect(leaked, "written to the process's streams or the console").toEqual([]);

  return { exitCode, stderr: stderr.read(), stdout: stdout.read() };
}

/** Runs `command` as {@link runCommand} does, with `--json`, and parses the document it printed. */
export async function runJson(command: CommandClass, argv: string[] = []) {
  const result = await runCommand(command, ["--json", ...argv]);
  return { ...result, json: JSON.parse(result.stdout) };
}
