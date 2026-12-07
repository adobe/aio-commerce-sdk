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
  detectPackageManager,
  findInstalledPackage,
} from "@adobe/aio-cli-lib-commerce/project";

import {
  hasUsableLibApp,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  SDK,
} from "#lib/project";

import type { CommandError } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";

/** The package manager of a project, as core detects it. */
export type PackageManager = Awaited<ReturnType<typeof detectPackageManager>>;

/** The message of a successful install. */
export const DEPENDENCIES_INSTALLED = "Dependencies installed successfully";

/**
 * Installs packages with the project's package manager, and prints them before and the success
 * after.
 *
 * @param root - The project root.
 * @param packages - The packages to install, for the message.
 * @param install - Installs them with the project's package manager.
 * @param log - Where it prints the packages and the success.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  packages: string[],
  install: (packageManager: PackageManager) => Promise<void>,
  log: Output["log"],
) {
  const packageManager = await detectPackageManager(root);
  log.step(
    `Installing the following dependencies with ${packageManager.name}:\n${formatList(packages)}\n\nThis may take a few seconds...`,
  );

  await install(packageManager);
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
export async function installLibraries(root: string, log: Output["log"]) {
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
    );
  }
}
