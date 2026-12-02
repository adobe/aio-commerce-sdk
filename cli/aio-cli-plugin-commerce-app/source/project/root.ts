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
import { APP_CONFIG_FILES } from "#project/app-config-file";

/** Finds the nearest folder, from `start` up, that has an `app.commerce.config` file. */
export async function findProjectRoot(start: string) {
  const file = await findUp(APP_CONFIG_FILES, { cwd: start });

  return file === undefined ? undefined : dirname(file);
}

/** The folder `init` sets up: the app project around `start`, else the nearest folder with a `package.json`, else `start`. */
export async function findInitRoot(start: string) {
  const projectRoot = await findProjectRoot(start);

  if (projectRoot) {
    return projectRoot;
  }

  const packageJson = await findUp("package.json", { cwd: start });

  return packageJson === undefined ? start : dirname(packageJson);
}

/**
 * Makes the project root the working directory, so aio's config reads the project's `.aio` and
 * `.env` files, as it does when a command runs from the root.
 *
 * @returns The project root.
 * @throws A {@link CommandError} If no folder from the working directory up is an app project.
 */
export async function enterProject() {
  const root = await findProjectRoot(process.cwd());

  if (!root) {
    throw new CommandError({
      code: "not-in-project",
      hint: "Run the command inside an app project, which has an app.commerce.config file at its root.",
      message: "This folder is not inside an Adobe Commerce app project.",
    });
  }

  process.chdir(root);

  aioConfig.reload();

  return root;
}
