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

import { Flags, Parser } from "@oclif/core";
import { expect, test } from "vitest";

import GraphQL from "#commands/api/graphql/index";
import Http from "#commands/api/http/index";

import type { Command } from "@oclif/core";

/** The plugin's commands. */
const COMMANDS: Command.Class[] = [Http, GraphQL];

/** What every example starts with, before the flags and arguments. */
const EXAMPLE_PREFIX = "<%= config.bin %> <%= command.id %>";

/** A placeholder of an example, such as `<SKU>`, inside a word. */
const PLACEHOLDER = /<[A-Z_-]+>/gu;

/** The words of an example after the prefix, keeping a quoted argument whole. */
const WORD = /"[^"]*"|\S+/gu;

test.each(
  COMMANDS.flatMap((command) =>
    (command.examples ?? []).map((example) => ({ command, example })),
  ),
)("parses the example $example", async ({ command, example }) => {
  // A placeholder stands for any value, such as a base URL or a SKU.
  const argv = (
    String(example).slice(EXAMPLE_PREFIX.length).match(WORD) ?? []
  ).map((word) => word.replaceAll(PLACEHOLDER, "x").replaceAll('"', ""));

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
