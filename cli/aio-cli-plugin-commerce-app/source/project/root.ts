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
import { findAppConfigFile } from "#project/lib-app";

/**
 * The folder `init` sets up: the nearest one with a `package.json`, from `start` up, else `start`.
 * The project's lib-app looks for the app config up to that folder too.
 */
export async function findInitRoot(start: string) {
  const packageJson = await findUp("package.json", { cwd: start });
  return packageJson === undefined ? start : dirname(packageJson);
}

/**
 * Changes to the project root, so aio's config reads the project's `.aio` and `.env` files as it
 * does when a command runs from the root. The project root is the folder of the app config file
 * that the project's lib-app finds from the working directory.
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
    throw new CommandError({
      code: "not-in-project",
      hint: "Run the command inside an app project, which has an app.commerce.config file at its root.",
      message: "This folder is not inside an Adobe Commerce app project.",
    });
  }

  const root = dirname(file);
  process.chdir(root);
  aioConfig.reload();
  return root;
}
