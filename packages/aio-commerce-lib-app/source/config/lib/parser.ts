/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { access } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";

import { validateCommerceAppConfig } from "./validate";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

type ImportedConfig = Record<string, unknown> & { default?: unknown };

const javaScriptConfigPaths = Object.freeze([
  "app.commerce.config.js",
  "app.commerce.config.cjs",
  "app.commerce.config.mjs",
]);

/** The names of a TypeScript app config file. */
export const typeScriptConfigPaths = Object.freeze([
  "app.commerce.config.ts",
  "app.commerce.config.mts",
  "app.commerce.config.cts",
]);

const configPaths = Object.freeze([
  ...javaScriptConfigPaths,
  ...typeScriptConfigPaths,
]);

/**
 * Check whether a commerce app config path uses a supported TypeScript format.
 * @param configFilePath The path to the config file.
 */
export function isTypeScriptConfig(configFilePath: string) {
  const configFileName = basename(configFilePath);
  return typeScriptConfigPaths.includes(configFileName);
}

/**
 * Finds a file in `dir` or the nearest folder above it, up to `stopAt` or the filesystem root.
 *
 * @param name - The file's name.
 * @param dir - The folder to start in.
 * @param stopAt - The last folder to look in.
 *
 * @returns The file's path, or `undefined` when no folder has it.
 */
async function findUp(
  name: string,
  dir: string,
  stopAt?: string,
): Promise<string | undefined> {
  const path = join(dir, name);
  const found = await access(path).then(
    () => true,
    () => false,
  );

  if (found) {
    return path;
  }

  return dir === stopAt || dir === dirname(dir)
    ? undefined
    : await findUp(name, dirname(dir), stopAt);
}

/**
 * Try to find (up to the nearest package.json file) the app config file.
 *
 * Searches for config files in the following order of priority:
 * 1. `app.commerce.config.js` - JavaScript (CommonJS or ESM)
 * 2. `app.commerce.config.cjs` - CommonJS
 * 3. `app.commerce.config.mjs` - ES Module
 * 4. `app.commerce.config.ts` - TypeScript
 * 5. `app.commerce.config.mts` - ES Module TypeScript
 * 6. `app.commerce.config.cts` - CommonJS TypeScript
 *
 * @param cwd The current working directory
 * @returns The path to the config file, or null if not found
 */
export async function resolveCommerceAppConfig(cwd = process.cwd()) {
  const start = resolve(cwd);
  const packageJsonPath = await findUp("package.json", start);

  if (!packageJsonPath) {
    return null;
  }

  const rootDirectory = dirname(packageJsonPath);

  for (const configPath of configPaths) {
    // biome-ignore lint/performance/noAwaitInLoops: must check paths in priority order and stop at the first match
    const configFilePath = await findUp(configPath, start, rootDirectory);

    if (configFilePath) {
      return configFilePath;
    }
  }

  return null;
}

/** Import a commerce app config module. */
async function importCommerceAppConfig(configFilePath: string) {
  try {
    const { createJiti } = await import("jiti");
    const jiti = createJiti(import.meta.url);
    return await jiti.import<ImportedConfig>(configFilePath);
  } catch (error) {
    const message = stringifyError(error);
    throw new Error(
      `Failed to read commerce app config file at ${configFilePath}: ${message}`,
      {
        cause: error,
      },
    );
  }
}

/**
 * Read the commerce app config file as-is, without validating it.
 *
 * Supports multiple config file formats (see {@link resolveCommerceAppConfig} for the list).
 * The config file must export a default export with the configuration object.
 *
 * @param cwd The current working directory
 * @returns The raw config object from the file
 * @throws {Error} If no config file is found or if the file doesn't export a default export
 */
export async function readCommerceAppConfig(
  cwd = process.cwd(),
): Promise<unknown> {
  const configFilePath = await resolveCommerceAppConfig(cwd);

  if (!configFilePath) {
    throw new Error(
      "Could not find a commerce app config file in the current working directory or its parents.",
    );
  }

  const config = await importCommerceAppConfig(configFilePath);

  if (
    !("default" in config) ||
    config.default === undefined ||
    config.default === null ||
    (typeof config.default === "object" &&
      Object.keys(config.default).length === 0)
  ) {
    throw new Error(
      "Commerce app config file does not export a default export or exports an empty object. Make sure you use `export default` or `module.exports = { /* your config */ }`",
    );
  }

  return config.default;
}

/** Whether the app config module exports any named symbols alongside its default export. */
export async function hasNamedCommerceAppConfigExports(cwd = process.cwd()) {
  const configFilePath = await resolveCommerceAppConfig(cwd);

  if (!configFilePath) {
    return false;
  }

  const config = await importCommerceAppConfig(configFilePath);
  return Object.keys(config).some((exportName) => exportName !== "default");
}

/**
 * Read the commerce app config file and parse its contents into its schema.
 *
 * Supports multiple config file formats (see {@link resolveCommerceAppConfig} for the list).
 * The config file must export a default export with the configuration object.
 *
 * @param cwd The current working directory
 * @returns The validated and parsed config object
 * @throws {Error} If no config file is found, if the file doesn't export a default export, or if validation fails
 */
export async function parseCommerceAppConfig(cwd = process.cwd()) {
  const config = await readCommerceAppConfig(cwd);
  return validateCommerceAppConfig(
    config,
  ) satisfies CommerceAppConfigOutputModel;
}
