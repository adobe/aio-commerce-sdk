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
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";

import {
  hasUsableLibApp,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  SDK,
} from "#lib/project";

import type { CommandError, Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import type {
  PackageManager,
  PackageManagerName,
} from "@adobe/aio-cli-lib-commerce/project";

/** What {@link installPackages} prints with. */
type InstallOutput = Pick<Output, "log" | "spinner" | "quiet">;

/** How {@link installPackages} picks and runs the package manager. */
type InstallOptions = {
  /** The command's diagnostics, which log the package manager's commands. */
  diagnostics?: Diagnostics;
  /** The package manager to install with, else the project's. */
  packageManager?: PackageManagerName;
};

/** The ranges `package.json` at `root` declares, by package name. */
async function readDeclaredRanges(root: string) {
  const pkg = await new ProjectDraft(root).readPackageJson();
  return { ...pkg?.devDependencies, ...pkg?.dependencies };
}

/**
 * Installs packages with the project's package manager under a spinner that names them, then prints
 * each one with the range `package.json` declares after the install.
 *
 * @param root - The project root.
 * @param packages - The packages to install, by name or as `name@range`.
 * @param install - Installs them with the project's package manager, passing `options` on to it.
 * @param output - The command's output.
 * @param options - The command's diagnostics, and the package manager to install with.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  packages: string[],
  install: (
    packageManager: PackageManager,
    options: { quiet: boolean },
  ) => Promise<void>,
  output: InstallOutput,
  options: InstallOptions = {},
) {
  const packageManager = await getPackageManager(root, options);
  const before = await readDeclaredRanges(root);
  const requested = packages.map((spec) => {
    const at = spec.indexOf("@", 1);
    const name = at === -1 ? spec : spec.slice(0, at);
    const range = at === -1 ? before[name] : spec.slice(at + 1);
    return { name, spec: range ? `${name}@${range}` : name };
  });

  await output.spinner(
    `Installing ${requested.map(({ spec }) => spec).join(", ")} with ${packageManager.name}`,
    async () => await install(packageManager, { quiet: output.quiet }),
  );

  const after = await readDeclaredRanges(root);
  const count = `${requested.length} ${requested.length === 1 ? "package" : "packages"}`;
  output.log.success(
    `Installed ${count} with ${packageManager.name}\n${formatList(
      requested.map(({ name }) =>
        after[name] ? `${name}@${after[name]}` : name,
      ),
    )}`,
  );
}

/**
 * Adds the SDK and lib-app, at the versions `init` installs, to the project at `root` with its
 * package manager, unless the project has the SDK and a lib-app the plugin can read.
 *
 * @param root - The project root.
 * @param output - The command's output, which shows the install.
 * @param options - The command's diagnostics, and the package manager to install with.
 *
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installLibraries(
  root: string,
  output: InstallOutput,
  options: InstallOptions = {},
) {
  const missing = findInstalledPackage(root, SDK) === undefined ? [SDK] : [];

  if (!hasUsableLibApp(root)) {
    missing.push(`${LIB_APP}@${LIB_APP_INSTALL_RANGE}`);
  }

  if (missing.length > 0) {
    await installPackages(
      root,
      missing,
      async (packageManager, runOptions) =>
        await packageManager.add(missing, runOptions),
      output,
      options,
    );
  }
}
