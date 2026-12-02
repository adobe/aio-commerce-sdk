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

import { extname, relative } from "node:path";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import * as v from "valibot";

import { CommandError } from "#base/error";
import { loadLibApp, loadLibAppConfig } from "#project/lib-app";
import { NOT_IN_PROJECT } from "#project/root";

import type { PackageJson } from "#project/package-json";

/** The format of an app config file, from its extension. A `.js` file has the module type of its package. */
export function appConfigFormat(path: string, pkg: PackageJson | undefined) {
  switch (extname(path)) {
    case ".cjs": {
      return "cjs";
    }

    case ".mjs": {
      return "esm";
    }

    case ".js": {
      return pkg?.type === "module" ? "esm" : "cjs";
    }

    default: {
      return "ts";
    }
  }
}

// The project's lib-app has its own copy of lib-core, so the error is matched by its name, not its class.
const ValidationErrorSchema = v.object({
  display: v.function(),
  name: v.literal("CommerceSdkValidationError"),
});

/** Turns an error that lib-app threw while reading the app config into a {@link CommandError}. */
export function appConfigError(error: unknown) {
  const hint = v.is(ValidationErrorSchema, error)
    ? String(error.display(false))
    : undefined;

  return new CommandError(
    { code: "invalid-app-config", hint, message: stringifyError(error) },
    { cause: error },
  );
}

/**
 * Reads and validates the app config of the project at `root` with its lib-app.
 *
 * @returns The config, and where it comes from.
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read, no app config,
 * or lib-app can't read it.
 */
async function readConfigAndSource(root: string) {
  const libApp = loadLibApp(root);
  const path = await libApp.config.resolveCommerceAppConfig(root);

  if (path === null) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  try {
    return {
      config: await libApp.config.parseCommerceAppConfig(root),
      libApp,
      source: {
        hasNamedExports:
          await libApp.config.hasNamedCommerceAppConfigExports(root),
        path: relative(root, path),
      },
    };
  } catch (error) {
    throw appConfigError(error);
  }
}

/**
 * Reads and validates the app config of the project at `root` with its lib-app, which must have
 * `./project`.
 *
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read, no app config,
 * or lib-app can't read it.
 */
export async function readAppConfig(root: string) {
  const { config } = await readConfigAndSource(root);
  return config;
}

/**
 * Reads and validates the app config of the project at `root` with its lib-app, whatever its version.
 *
 * @throws A {@link CommandError} If the project has no lib-app, or lib-app can't read the config.
 */
export async function parseAppConfig(root: string) {
  const config = loadLibAppConfig(root);

  try {
    return await config.parseCommerceAppConfig(root);
  } catch (error) {
    throw appConfigError(error);
  }
}

/**
 * Describes what the project at `root` needs, with its own lib-app.
 *
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read, or lib-app can't read the app config.
 */
export async function describeProject(root: string) {
  const { config, libApp, source } = await readConfigAndSource(root);
  return libApp.project.describeProject(config, source);
}
