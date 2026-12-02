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

import { dirname } from "node:path";

// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { findUp } from "@aio-commerce-sdk/scripting-utils/project";

import { CommandError } from "#base/error";
import { findAppConfigFile, NOT_IN_PROJECT } from "#project/lib-app";

/** The folder `init` sets up: the nearest one with a `package.json`, from `start` up, else `start`. */
export async function findInitRoot(start: string) {
  const packageJson = await findUp("package.json", { cwd: start });
  return packageJson === undefined ? start : dirname(packageJson);
}

/**
 * Changes the working directory to the project root, the folder of the app config file, and
 * reloads aio's config.
 *
 * @returns The project root.
 * @throws A {@link CommandError} If no folder from the working directory up has a `package.json`,
 * the project has no lib-app, or its lib-app finds no app config.
 */
export async function enterProject() {
  const cwd = process.cwd();
  const packageJson = await findUp("package.json", { cwd });
  const file =
    packageJson === undefined ? undefined : await findAppConfigFile(cwd);

  if (file === undefined) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  const root = dirname(file);
  process.chdir(root);
  // aio's config reads the `.aio` and `.env` files of the working directory.
  aioConfig.reload();
  return root;
}
