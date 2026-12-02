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

import { CommandError } from "#base/error";
import { formatTree } from "#output/style";
import { run } from "#process";

import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import type { Log } from "#output/log";

/**
 * Runs a package manager command line in the project at `root`, with its output on stderr.
 *
 * @param commandLine - The command line, from scripting-utils, such as `getProjectInstallCommand`.
 * @param root - The project's folder.
 * @throws A {@link CommandError} If it fails.
 */
export async function runPackageManager(
  { args, command }: { args: string[]; command: string },
  root: string,
) {
  try {
    await run(command, args, root);
  } catch (error) {
    const line = [command, ...args].join(" ");
    throw new CommandError(
      {
        code: "install-failed",
        hint: `Run \`${line}\` in ${root} to see why.`,
        message: `\`${line}\` failed.`,
      },
      { cause: error },
    );
  }
}

/** What a command prints after the package manager succeeded. */
export const INSTALLED_MESSAGE = "Dependencies installed successfully";

/**
 * Installs packages with {@link runPackageManager}, and prints the packages before and the success after.
 *
 * @param root - The project's folder.
 * @param packageManager - The project's package manager.
 * @param packages - The packages that the command line installs, for the message.
 * @param commandLine - The command line, from scripting-utils: `getProjectInstallCommand` for
 * the packages `package.json` declares, or `getInstallCommand` to add packages.
 * @param log - Where it prints for people.
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  packageManager: PackageManager,
  packages: string[],
  commandLine: { args: string[]; command: string },
  log: Log,
) {
  log.step(
    `Installing the following dependencies with ${packageManager}:\n${formatTree(packages)}\n\nThis may take a few seconds...`,
  );

  await runPackageManager(commandLine, root);
  log.success(INSTALLED_MESSAGE);
}
