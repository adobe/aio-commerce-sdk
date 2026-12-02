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

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";

import { CommandError } from "#base/error";
import { hasText } from "#base/text";

/** The names lib-app loads the app's config from. */
const APP_CONFIG_FILES = [
  "app.commerce.config.js",
  "app.commerce.config.cjs",
  "app.commerce.config.mjs",
  "app.commerce.config.ts",
  "app.commerce.config.mts",
  "app.commerce.config.cts",
];

/** The name of the folder's `app.commerce.config` file, or `undefined` when it has none. */
export function findAppConfigFile(dir: string) {
  return APP_CONFIG_FILES.find((name) => existsSync(join(dir, name)));
}

/** Whether the folder has an `app.commerce.config` file. */
export function hasAppConfigFile(dir: string) {
  return findAppConfigFile(dir) !== undefined;
}

/** Finds the nearest folder, from `start` up, that has an `app.commerce.config` file. */
export function findProjectRoot(start: string) {
  for (let dir = start; ; dir = dirname(dir)) {
    if (hasAppConfigFile(dir)) {
      return dir;
    }

    if (dirname(dir) === dir) {
      return;
    }
  }
}

/** The folder `init` sets up: the app project around `start`, else the nearest folder with a `package.json`, else `start`. */
export function findInitRoot(start: string) {
  const projectRoot = findProjectRoot(start);

  if (hasText(projectRoot)) {
    return projectRoot;
  }

  for (let dir = start; ; dir = dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) {
      return dir;
    }

    if (dirname(dir) === dir) {
      return start;
    }
  }
}

/**
 * Makes the project root the working directory, so aio's config reads the project's `.aio` and
 * `.env` files, as it does when a command runs from the root.
 *
 * @returns The project root.
 * @throws A {@link CommandError} If no folder from the working directory up is an app project.
 */
export function enterProject() {
  const root = findProjectRoot(process.cwd());

  if (!hasText(root)) {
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
