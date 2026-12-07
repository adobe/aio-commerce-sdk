#!/usr/bin/env node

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

const NO_CLI = "@adobe/aio-commerce-lib-config 2 has no CLI.";

/** The command that replaces each old `encryption` command. */
const REPLACEMENTS = {
  setup: "aio commerce app config encryption setup",
  validate: "aio commerce app config encryption doctor",
};

const [command, target] = process.argv.slice(2);
const isHelp =
  command === undefined || ["help", "-h", "--help"].includes(command);

if (command === "encryption" && Object.hasOwn(REPLACEMENTS, target)) {
  console.error(
    [
      `aio-commerce-lib-config encryption ${target} did nothing. ${NO_CLI}`,
      `Run ${REPLACEMENTS[target]} instead.`,
      "Install it with aio plugins install @adobe/aio-cli-plugin-commerce.",
    ].join("\n"),
  );
  process.exitCode = 1;
} else {
  console.error(
    [
      `${NO_CLI} Run these commands instead:`,
      ...Object.entries(REPLACEMENTS).map(
        ([old, replacement]) =>
          `  aio-commerce-lib-config encryption ${old.padEnd(10)}${replacement}`,
      ),
      "Install them with aio plugins install @adobe/aio-cli-plugin-commerce.",
    ].join("\n"),
  );
  process.exitCode = isHelp ? 0 : 1;
}
