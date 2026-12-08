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

import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { Flags, Parser } from "@oclif/core";
import { describe, expect, test } from "vitest";

import Info from "#commands/info";
import { COMMAND_FOLDERS } from "#lib/command-folders";
import { runJson } from "#test/fixtures/run-command";

import type { Command } from "@oclif/core";

const requireFromHere = createRequire(import.meta.url);

/** What every example starts with, before the flags and arguments. */
const EXAMPLE_PREFIX = "<%= config.bin %> <%= command.id %>";
/** A placeholder of an example, such as `<RUN-ID>`. */
const PLACEHOLDER = /^<[A-Z_-]+>$/u;

// oclif's manifest and help read each command through this function, which its exports map hides.
const { cacheCommand } = requireFromHere(
  join(
    dirname(requireFromHere.resolve("@oclif/core")),
    "util/cache-command.js",
  ),
) as { cacheCommand: (command: Command.Class) => Promise<Command.Cached> };

const commandFiles = await Promise.all(
  Object.keys(COMMAND_FOLDERS).map(async (folder) => {
    const dir = fileURLToPath(
      new URL(`../../../source/${folder}`, import.meta.url),
    );
    const files = await readdir(dir, { recursive: true });
    return files
      .filter((path) => basename(path) === "index.ts")
      .map((path) => join(folder, path));
  }),
);
const commands = await Promise.all(
  commandFiles.flat().map(async (path): Promise<[string, Command.Class]> => {
    const module: { default: Command.Class } = await import(
      fileURLToPath(new URL(`../../../source/${path}`, import.meta.url))
    );

    return [path, module.default];
  }),
);

describe("BaseCommand", () => {
  test("exits with 1 outside an app project", async () => {
    await withTempFiles(
      { "src/index.js": 'export const name = "app";\n' },
      async (folder) => {
        const result = await withChdir(join(folder, "src"), () =>
          runJson(Info),
        );

        expect(result.exitCode).toBe(1);
        expect(result.json.error.code).toBe("not-in-project");
      },
    );
  });

  test.each(commands)(
    "gives %s --verbose in oclif's manifest",
    async (_path, command) => {
      const cached = await cacheCommand(command);

      expect(Object.keys(cached.flags)).toContain("verbose");
    },
  );

  test.each(
    commands.flatMap(([path, command]) =>
      (command.examples ?? []).map((example) => ({ command, example, path })),
    ),
  )("parses the example of $path: $example", async ({ command, example }) => {
    // A placeholder stands for any value, such as a base URL or a run id.
    const argv = String(example)
      .slice(EXAMPLE_PREFIX.length)
      .split(" ")
      .filter(Boolean)
      .map((word) =>
        PLACEHOLDER.test(word)
          ? "https://na1.api.commerce.adobe.com/tenant-1"
          : word,
      );

    await expect(
      Parser.parse(argv, {
        args: command.args,
        // oclif adds --json while it parses a command that enables it.
        flags: {
          ...command.baseFlags,
          ...command.flags,
          ...(command.enableJsonFlag && { json: Flags.boolean() }),
        },
        strict: true,
      }),
    ).resolves.toHaveProperty("raw");
  });
});
