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

import { PassThrough, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { format, stripVTControlCharacters } from "node:util";

import { Config, Errors, Plugin, settings } from "@oclif/core";
import { expect, vi } from "vitest";

import type { CommandStreams } from "@adobe/aio-cli-lib-commerce";
import type { Command } from "@oclif/core";

const PLUGIN_ROOT = fileURLToPath(new URL("../..", import.meta.url));

// The command classes come from source, so oclif has nothing to transpile.
settings.enableAutoTranspile = false;

/** The hooks of the instance plugin, which the tests give the plugin, as oclif declares them. */
const INSTANCE_PLUGIN_HOOKS = {
  "commerce:instance:bind": {
    identifier: "bind",
    target: "./test/fixtures/instance-plugin.ts",
  },
  "commerce:instance:resolve": {
    identifier: "resolve",
    target: "./test/fixtures/instance-plugin.ts",
  },
};

/** How {@link runCommand} runs a command. */
type RunOptions = {
  /** Whether the instance plugin's hooks answer, as when the facade is installed. On by default. */
  instancePlugin?: boolean;

  /** Other plugins oclif lists, by name and version, such as the aio CLI's own. None by default. */
  plugins?: Record<string, string>;
};

/**
 * A command of the plugin, built with the streams it writes to, whose `run` {@link runCommand}
 * calls through a subclass.
 */
type CommandClass = new (
  argv: string[],
  config: Config,
  streams: CommandStreams,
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
 * Runs `command` with `argv` on streams of its own, and returns its exit code and its stdout and
 * stderr without ANSI codes. Fails the test when the plugin writes to the process's streams or the
 * console instead; child processes, such as npm, aren't checked.
 */
export async function runCommand(
  command: CommandClass,
  argv: string[] = [],
  { instancePlugin = true, plugins = {} }: RunOptions = {},
) {
  const stdout = collect();
  const stderr = collect();
  const { pjson } = await Config.load(PLUGIN_ROOT);
  const config = await Config.load({
    pjson: {
      ...pjson,
      oclif: {
        ...pjson.oclif,
        hooks: instancePlugin ? INSTANCE_PLUGIN_HOOKS : {},
      },
    },
    root: PLUGIN_ROOT,
  });

  await Promise.all(
    Object.entries(plugins).map(async ([name, version]) => {
      // A linked plugin takes its root as given, so it needs no package on disk. This folder has
      // no oclif manifest, so the plugin loads no commands.
      const plugin = new Plugin({
        pjson: { name, oclif: {}, version },
        root: fileURLToPath(new URL(".", import.meta.url)),
        type: "link",
      });
      await plugin.load();
      config.plugins.set(name, plugin);
    }),
  );

  // `_run`, which runs `init`, `run`, `catch` and `finally` as oclif does, is protected.
  class TestCommand extends command {
    public runInTest() {
      return this._run();
    }
  }

  // Vitest's console doesn't write through the process's streams.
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
      stdin: new PassThrough(),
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
export async function runJson(
  command: CommandClass,
  argv: string[] = [],
  options: RunOptions = {},
) {
  const result = await runCommand(command, ["--json", ...argv], options);
  return { ...result, json: JSON.parse(result.stdout) };
}

/**
 * Advances the fake clock in small steps until `promise` settles, so the command reaches each of
 * its waits.
 */
export async function settle<T>(promise: Promise<T>) {
  let settled = false;
  const result = promise.finally(() => {
    settled = true;
  });

  while (!settled) {
    // biome-ignore lint/performance/noAwaitInLoops: Each step lets the command reach its next wait.
    await vi.advanceTimersByTimeAsync(100);
  }

  return await result;
}
