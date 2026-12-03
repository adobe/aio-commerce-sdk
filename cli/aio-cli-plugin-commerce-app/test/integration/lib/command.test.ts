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
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { describe, expect, test } from "vitest";

import Info from "#commands/info";
import { runJson } from "#test/fixtures/run-command";

import type { Command } from "@oclif/core";

const requireFromHere = createRequire(import.meta.url);

// oclif's manifest and help read each command through this function, which its exports map hides.
const { cacheCommand } = requireFromHere(
  join(
    dirname(requireFromHere.resolve("@oclif/core")),
    "util/cache-command.js",
  ),
) as { cacheCommand: (command: Command.Class) => Promise<Command.Cached> };

const COMMANDS_DIR = fileURLToPath(
  new URL("../../../source/commands", import.meta.url),
);
const commandFiles = (await readdir(COMMANDS_DIR, { recursive: true })).filter(
  (path) => basename(path) === "index.ts",
);
const commands = await Promise.all(
  commandFiles.map(async (path): Promise<[string, Command.Class]> => {
    const module: { default: Command.Class } = await import(
      join(COMMANDS_DIR, path)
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
});
