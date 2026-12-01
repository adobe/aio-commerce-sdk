#!/usr/bin/env node

/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import consola from "consola";

import { exec as generateActionsCommand } from "#deprecated/commands/generate/actions/main";
import { exec as generateManifestCommand } from "#deprecated/commands/generate/manifest/main";
import { exec as generateSchemaCommand } from "#deprecated/commands/generate/schema/main";
import { exec as postAppDeployHookCommand } from "#deprecated/commands/hooks/post-app-deploy/main";
import { exec as postinstallHookCommand } from "#deprecated/commands/hooks/postinstall";
import { exec as preAppBuildHookCommand } from "#deprecated/commands/hooks/pre-app-build";
import { exec as preAppDevHookCommand } from "#deprecated/commands/hooks/pre-app-dev";
import { exec as preAppRunHookCommand } from "#deprecated/commands/hooks/pre-app-run";
import { exec as initCommand } from "#deprecated/commands/init/main";
import { exec as upgradeStatusCommand } from "#deprecated/commands/upgrade/status/main";
import { exec as upgradeWatchCommand } from "#deprecated/commands/upgrade/watcher/main";

const NAMESPACE = "@adobe/aio-commerce-lib-app";

const args = process.argv.slice(2);
const [command, subcommand, ...targetArgs] = args;

const USAGE = `
Usage: ${NAMESPACE} <command> [target]

Commands:
  init                 Initialize the project (recommended for first-time setup)
  
  generate <target>    Generate artifacts
    all                Generate app manifest and runtime actions
    actions            Generate runtime actions only
    manifest           Generate app manifest only
    schema             Generate configuration schema only

  upgrade <target>     Work with app upgrade runs
    status [run-id]    Check an upgrade run, or the latest one without a run id

  help                 Show this help message

Examples:
  ${NAMESPACE} init
  ${NAMESPACE} generate all
  ${NAMESPACE} generate manifest
  ${NAMESPACE} generate actions
  ${NAMESPACE} generate schema
  ${NAMESPACE} upgrade status
  ${NAMESPACE} upgrade status <run-id>
`;

/** Run all generate targets in sequence */
async function generateAll() {
  await generateActionsCommand();
  await generateManifestCommand();
  await generateSchemaCommand();
}

/** Command handlers registry mapping command names to their subcommand handlers */
const COMMANDS = {
  generate: {
    actions: generateActionsCommand,
    all: generateAll,
    manifest: generateManifestCommand,
    schema: generateSchemaCommand,
  },

  // Hooks are "internal" commands.
  // Users should not need to run these commands directly.
  hooks: {
    "post-app-deploy": postAppDeployHookCommand,
    postinstall: postinstallHookCommand,
    "pre-app-build": preAppBuildHookCommand,
    "pre-app-dev": preAppDevHookCommand,
    "pre-app-run": preAppRunHookCommand,
  },
  init: initCommand,
  upgrade: {
    status: upgradeStatusCommand,
    watch: upgradeWatchCommand,
  },
} as const;

/**
 * Generic command handler that dispatches to specific command implementations
 * @param commandName - The name of the command (for error messages)
 * @param target - The target subcommand to execute
 * @param handlers - Map of target names to handler functions
 */
async function handleCommand(
  commandName: string,
  target: string,
  handlerArgs: string[],
  handlers: Record<string, (...args: string[]) => Promise<unknown>>,
) {
  function invalidTargetError(message: string) {
    consola.error(message);
    consola.info(`Available targets: ${Object.keys(handlers).join(" | ")}`);

    process.exit(1);
  }

  if (!target) {
    invalidTargetError(`No ${commandName} target specified`);
  }

  const handler = handlers[target];

  if (!handler) {
    invalidTargetError(`Unknown ${commandName} target: ${target}`);
  }

  await handler(...handlerArgs);
}

async function main() {
  if (
    !command ||
    command === "help" ||
    command === "--help" ||
    command === "-h"
  ) {
    consola.log.raw(USAGE);
    process.exit(0);
  }

  try {
    const handlers = COMMANDS[command as keyof typeof COMMANDS];

    if (!handlers) {
      consola.error(`Unknown command: ${command}`);
      consola.log.raw(USAGE);

      process.exit(1);
    }

    // Handle direct commands (like init) that don't have subcommands
    if (typeof handlers === "function") {
      await handlers();
      return;
    }

    // Handle commands with subcommands (like generate)
    await handleCommand(command, subcommand, targetArgs, handlers);
  } catch (error) {
    consola.error(stringifyError(error));
  }
}

main();
