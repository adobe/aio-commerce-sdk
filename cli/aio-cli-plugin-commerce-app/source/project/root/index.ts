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
import { findLibAppConfig, loadLibAppConfig } from "#project/lib-app";

/** The error of a command run outside an app project. */
export const NOT_IN_PROJECT = {
  code: "not-in-project",
  hint: "Run the command inside an app project, which has an app.commerce.config file at its root.",
  message: "This folder is not inside an Adobe Commerce app project.",
} as const;

/**
 * Finds the app config file with the lib-app that `dir` resolves, which looks in `dir` and its
 * parents up to the nearest `package.json`.
 *
 * @returns The path of the file, or `null` when there is none or `dir` resolves no lib-app.
 */
export async function findAppConfigFile(dir: string) {
  const config = findLibAppConfig(dir);
  return config ? await config.resolveCommerceAppConfig(dir) : null;
}

/**
 * Finds the app config file as {@link findAppConfigFile} does, in a project that must have one.
 *
 * @throws A {@link CommandError} If `dir` resolves no lib-app, or there is no app config file.
 */
export async function requireAppConfigFile(dir: string) {
  const file = await loadLibAppConfig(dir).resolveCommerceAppConfig(dir);

  if (file === null) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  return file;
}

/**
 * Changes the working directory to the project root, the folder of the app config file that the
 * project's lib-app finds from the working directory, and reloads aio's config.
 *
 * @returns The project root.
 * @throws A {@link CommandError} If no folder from the working directory up has a `package.json`,
 * the project has no lib-app, or its lib-app finds no app config.
 */
export async function enterProject() {
  const cwd = process.cwd();

  if ((await findUp("package.json", { cwd })) === undefined) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  const root = dirname(await requireAppConfigFile(cwd));
  process.chdir(root);
  // aio's config reads the `.aio` and `.env` files of the working directory.
  aioConfig.reload();
  return root;
}
