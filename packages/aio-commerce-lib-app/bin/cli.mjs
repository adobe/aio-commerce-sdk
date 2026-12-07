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

const NO_CLI = "@adobe/aio-commerce-lib-app 3 has no CLI.";
const INSTALL =
  "Install it with aio plugins install @adobe/aio-cli-plugin-commerce.";

const MIGRATE_HOOKS =
  "Run aio commerce app migrate once. It moves the hooks in ext.config.yaml to aio commerce app hooks.";

/** Each old command and the command that replaces it, for the help. */
const REPLACEMENTS = [
  ["init", "aio commerce app init"],
  ["generate <target>", "aio commerce app sync"],
  ["hooks <hook>", "aio commerce app migrate, once"],
  ["upgrade status [run-id]", "aio commerce app upgrade status [run-id]"],
  ["upgrade watch <ext> <run>", "aio commerce app upgrade status <run-id>"],
];

/**
 * The lines an old command prints and its exit code, or `undefined` for a command the CLI never
 * had.
 *
 * @param command - The first argument.
 * @param target - The second argument.
 */
function describe(command, target) {
  if (command === "init") {
    return {
      exit: 1,
      lines: [
        `aio-commerce-lib-app init did nothing. ${NO_CLI}`,
        "Run aio commerce app init instead.",
      ],
    };
  }

  if (command === "generate") {
    return {
      exit: 1,
      lines: [
        `aio-commerce-lib-app generate ${target ?? "all"} did nothing. ${NO_CLI}`,
        "Run aio commerce app sync instead. It updates every generated file.",
      ],
    };
  }

  if (command === "hooks") {
    switch (target) {
      case "pre-app-build":
      case "pre-app-dev":
      case "pre-app-run": {
        return {
          exit: 1,
          lines: [
            `aio-commerce-lib-app hooks ${target} did nothing, so the project's generated files were not updated.`,
            MIGRATE_HOOKS,
          ],
        };
      }

      case "post-app-deploy": {
        return {
          exit: 1,
          lines: [
            "aio-commerce-lib-app hooks post-app-deploy did nothing. The app was deployed but not upgraded on its Commerce instance.",
            "Run aio commerce app migrate once, then aio commerce app upgrade to upgrade it now, or deploy again with aio app deploy.",
          ],
        };
      }

      // A failing postinstall fails every install of the project, so this one exits 0.
      case "postinstall": {
        return {
          exit: 0,
          lines: [
            `aio-commerce-lib-app hooks postinstall did nothing. ${NO_CLI}`,
            "Run aio commerce app migrate once. It removes this command from the postinstall script in package.json.",
          ],
        };
      }

      default: {
        return;
      }
    }
  }

  if (command === "upgrade" && target === "status") {
    return {
      exit: 1,
      lines: [
        `aio-commerce-lib-app upgrade status did nothing. ${NO_CLI}`,
        "Run aio commerce app upgrade status [run-id] instead, with --follow to record the outcome.",
      ],
    };
  }

  if (command === "upgrade" && target === "watch") {
    return {
      exit: 1,
      lines: [
        "aio-commerce-lib-app upgrade watch did nothing.",
        "Check the run with aio commerce app upgrade status <run-id>.",
      ],
    };
  }
}

const args = process.argv.slice(2);
const isHelp = args.length === 0 || ["help", "-h", "--help"].includes(args[0]);
const described = isHelp ? undefined : describe(args[0], args[1]);

if (described) {
  console.error([...described.lines, INSTALL].join("\n"));
  process.exitCode = described.exit;
} else {
  const width = Math.max(...REPLACEMENTS.map(([old]) => old.length)) + 2;
  console.error(
    [
      `${NO_CLI} Run these commands instead:`,
      ...REPLACEMENTS.map(
        ([old, replacement]) =>
          `  aio-commerce-lib-app ${old.padEnd(width)}${replacement}`,
      ),
      "Install them with aio plugins install @adobe/aio-cli-plugin-commerce.",
    ].join("\n"),
  );
  process.exitCode = isHelp ? 0 : 1;
}
