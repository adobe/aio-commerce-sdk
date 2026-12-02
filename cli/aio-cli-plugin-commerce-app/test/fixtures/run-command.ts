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
import { format, stripVTControlCharacters } from "node:util";

import { Errors, settings } from "@oclif/core";
import { expect, vi } from "vitest";

import type { Command } from "@oclif/core";
import type { OutputStreams } from "#output/streams";

const PLUGIN_ROOT = new URL("../..", import.meta.url).pathname;

// The tests load the command classes from source, so oclif must not look for a source path to transpile.
settings.enableAutoTranspile = false;

function collect() {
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
 * stdout and stderr, without ANSI codes. Fails the test when the plugin itself writes to the
 * process's streams or the console instead. Child processes, such as npm and `aio`, write to the
 * file descriptors directly, so the check doesn't see them.
 */
export async function runCommand(command: typeof Command, argv: string[] = []) {
  const stdout = collect();
  const stderr = collect();
  const streams: OutputStreams = {
    stderr: stderr.stream,
    stdout: stdout.stream,
  };

  // oclif's static `run` creates the command with `new this(argv, config)`, which gets no streams.
  const withStreams: {
    run: (argv: string[], root: string) => Promise<unknown>;
  } = new Proxy(command, {
    construct: (target, [commandArgv, config]) =>
      Reflect.construct(target, [commandArgv, config, streams]),
  });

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
    await withStreams.run(argv, PLUGIN_ROOT);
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
