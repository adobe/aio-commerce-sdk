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

import { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import { formatTree } from "@aio-cli-plugin-commerce/common/output/style";
import {
  detectPackageManager,
  getInstallCommand,
  getInstalledPackageVersion,
} from "@aio-commerce-sdk/scripting-utils/project";

import { spawnCommand } from "#lib/process";
import {
  hasUsableLibApp,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  SDK,
} from "#lib/project";

import type { Log } from "@aio-cli-plugin-commerce/common/output/log";
import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";

/** The message of a successful install. */
export const DEPENDENCIES_INSTALLED = "Dependencies installed successfully";

/** A package manager command line, as scripting-utils builds it. */
type CommandLine = { args: string[]; command: string };

/**
 * Runs a package manager command line in the project at `root`, with its output on stderr.
 *
 * @param commandLine - The command line, as scripting-utils builds it, such as
 * `getProjectInstallCommand`.
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If it fails.
 */
export async function runPackageManager(
  commandLine: CommandLine,
  root: string,
) {
  const { args, command } = commandLine;
  try {
    await spawnCommand(command, args, root);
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

/**
 * Installs packages with the project's package manager, and prints them before and the success
 * after.
 *
 * @param root - The project root.
 * @param packages - The packages to install, for the message.
 * @param commandLine - Builds the command line that installs them for the project's package
 * manager.
 * @param log - Where it prints the packages and the success.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  packages: string[],
  commandLine: (packageManager: PackageManager) => CommandLine,
  log: Log,
) {
  const packageManager = await detectPackageManager(root);
  log.step(
    `Installing the following dependencies with ${packageManager}:\n${formatTree(packages)}\n\nThis may take a few seconds...`,
  );

  await runPackageManager(commandLine(packageManager), root);
  log.success(DEPENDENCIES_INSTALLED);
}

/**
 * Adds the SDK and lib-app, at the versions `init` installs, to the project at `root` with its
 * package manager, unless the project has the SDK and a lib-app the plugin can read.
 *
 * @param root - The project root.
 * @param log - Where it prints the packages it installs.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installLibraries(root: string, log: Log) {
  const missing =
    (await getInstalledPackageVersion(SDK, root)) === null ? [SDK] : [];

  if (!hasUsableLibApp(root)) {
    missing.push(`${LIB_APP}@${LIB_APP_INSTALL_RANGE}`);
  }

  if (missing.length > 0) {
    await installPackages(
      root,
      missing,
      (packageManager) => getInstallCommand(packageManager, missing),
      log,
    );
  }
}
