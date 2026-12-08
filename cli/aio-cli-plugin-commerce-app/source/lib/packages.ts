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

import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import {
  findInstalledPackage,
  getPackageManager,
} from "@adobe/aio-cli-lib-commerce/project";

import {
  hasUsableLibApp,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  SDK,
} from "#lib/project";

import type { CommandError, Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import type { PackageManager } from "@adobe/aio-cli-lib-commerce/project";

/**
 * Installs packages with the project's package manager, and prints them before and the success
 * after.
 *
 * @param root - The project root.
 * @param packages - The packages to install, for the message.
 * @param install - Installs them with the project's package manager.
 * @param log - Where it prints the packages and the success.
 * @param diagnostics - The command's diagnostics, which log the package manager's commands.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  packages: string[],
  install: (packageManager: PackageManager) => Promise<void>,
  log: Output["log"],
  diagnostics?: Diagnostics,
) {
  const packageManager = await getPackageManager(root, { diagnostics });
  const count = `${packages.length} ${packages.length === 1 ? "package" : "packages"}`;
  log.step(
    `Installing ${count} with ${packageManager.name}\n${formatList(packages)}`,
  );

  await install(packageManager);
  log.success(`Installed ${count}.`);
}

/**
 * Adds the SDK and lib-app, at the versions `init` installs, to the project at `root` with its
 * package manager, unless the project has the SDK and a lib-app the plugin can read.
 *
 * @param root - The project root.
 * @param log - Where it prints the packages it installs.
 * @param diagnostics - The command's diagnostics, which log the package manager's commands.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installLibraries(
  root: string,
  log: Output["log"],
  diagnostics?: Diagnostics,
) {
  const missing = findInstalledPackage(root, SDK) === undefined ? [SDK] : [];

  if (!hasUsableLibApp(root)) {
    missing.push(`${LIB_APP}@${LIB_APP_INSTALL_RANGE}`);
  }

  if (missing.length > 0) {
    await installPackages(
      root,
      missing,
      async (packageManager) => await packageManager.add(missing),
      log,
      diagnostics,
    );
  }
}
