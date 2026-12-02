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

import {
  detectPackageManager,
  getInstallCommand,
  getInstalledPackageVersion,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";

import { CommandError } from "#lib/errors";
import { formatTree } from "#lib/output/style";
import { run } from "#lib/process";
import {
  hasUsableLibApp,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  SDK,
} from "#lib/project";

import type { Log } from "#lib/output/log";

/**
 * Runs a package manager command line in the project at `root`, with its output on stderr.
 *
 * @param commandLine - The command line, from scripting-utils, such as `getProjectInstallCommand`.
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

/**
 * Installs packages with the project's package manager, and prints them before and the success after.
 *
 * @param install - `add: true` adds `packages` to `package.json`. `add: false` installs what
 * `package.json` declares, and `packages` names the missing ones for the message.
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  install: { add: boolean; packages: string[] },
  log: Log,
) {
  const packageManager = await detectPackageManager(root);
  log.step(
    `Installing the following dependencies with ${packageManager}:\n${formatTree(install.packages)}\n\nThis may take a few seconds...`,
  );

  await runPackageManager(
    install.add
      ? getInstallCommand(packageManager, install.packages)
      : getProjectInstallCommand(packageManager),
    root,
  );

  log.success("Dependencies installed successfully");
}

/**
 * Adds the SDK and lib-app, at the versions `init` installs, to the project at `root` with its
 * package manager, unless the project has the SDK and a lib-app the plugin can read.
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
    await installPackages(root, { add: true, packages: missing }, log);
  }
}
