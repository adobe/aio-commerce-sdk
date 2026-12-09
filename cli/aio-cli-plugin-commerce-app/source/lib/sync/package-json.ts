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

import { formatCommand } from "@adobe/aio-cli-lib-commerce/output";
import { set } from "es-toolkit/compat";
import { resolveCommand } from "package-manager-detector";

import {
  appendCommand,
  COMMAND_SEPARATOR,
  splitCommands,
} from "#lib/sync/command-chain";

import type { PackageManager } from "@adobe/aio-cli-lib-commerce/project";
import type { PackageNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { PackageJson } from "type-fest";

/**
 * Lists the names of the packages `needs` declares.
 *
 * @param needs - What the project needs.
 */
export function getNeededPackageNames(needs: PackageNeeds[]) {
  return [
    ...new Set(
      needs.flatMap((need) => [
        ...Object.keys(need.dependencies ?? {}),
        ...Object.keys(need.devDependencies ?? {}),
      ]),
    ),
  ];
}

/** The package managers that can run a project's scripts. */
const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

/**
 * Puts `command`, which runs a script, in a command chain: in place of the command that runs the
 * same script with another package manager, else at the end.
 *
 * @param chain - The command chain.
 * @param command - The command, as the project's package manager runs the script.
 * @param script - The script it runs.
 */
function putScriptRun(
  chain: string | undefined,
  command: string,
  script: string,
) {
  const runs = new Set(
    PACKAGE_MANAGERS.map((agent) => {
      const resolved = resolveCommand(agent, "run", [script]);
      return resolved && formatCommand([resolved.command, ...resolved.args]);
    }),
  );

  const commands = splitCommands(chain);
  const index = commands.findIndex((entry) => runs.has(entry));

  if (index === -1) {
    return appendCommand(chain, command);
  }

  return commands
    .filter((entry, at) => at === index || !runs.has(entry))
    .map((entry) => (runs.has(entry) ? command : entry))
    .join(COMMAND_SEPARATOR);
}

/**
 * Adds the `scripts` the project needs, and runs each one that is `partOf` another from that
 * script.
 */
function addScripts(
  pkg: PackageJson,
  packageManager: PackageManager,
  scripts: PackageNeeds["scripts"] = [],
) {
  for (const script of scripts) {
    pkg.scripts ??= {};
    pkg.scripts[script.name] = script.command;

    if (script.partOf) {
      pkg.scripts[script.partOf] = putScriptRun(
        pkg.scripts[script.partOf],
        formatCommand(packageManager.command("run", [script.name])),
        script.name,
      );
    }
  }
}

/** Adds to `key` each package that neither `dependencies` nor `devDependencies` lists. */
function declareMissingPackages(
  pkg: PackageJson,
  key: "dependencies" | "devDependencies",
  packages: Record<string, string> = {},
) {
  for (const [name, range] of Object.entries(packages)) {
    const declared =
      Object.hasOwn(pkg.dependencies ?? {}, name) ||
      Object.hasOwn(pkg.devDependencies ?? {}, name);

    if (!declared) {
      pkg[key] = { ...pkg[key], [name]: range };
    }
  }
}

/**
 * Adds to `package.json` what the project needs: the import aliases, the scripts and their place in
 * the chain each one joins, the fields, and the packages it doesn't declare yet.
 *
 * @param pkg - The `package.json`, edited in place.
 * @param needs - What the project needs.
 * @param packageManager - The project's package manager, which runs the scripts.
 */
export function reconcilePackageJson(
  pkg: PackageJson,
  needs: PackageNeeds[],
  packageManager: PackageManager,
) {
  for (const need of needs) {
    if (need.imports) {
      pkg.imports ??= {};
      Object.assign(pkg.imports, need.imports);
    }

    addScripts(pkg, packageManager, need.scripts);
    declareMissingPackages(pkg, "dependencies", need.dependencies);
    declareMissingPackages(pkg, "devDependencies", need.devDependencies);

    for (const { path, value } of need.fields ?? []) {
      set(pkg, path, value);
    }
  }
}
