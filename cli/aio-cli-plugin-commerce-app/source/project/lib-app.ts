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

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";

import { satisfies } from "semver";

import { CommandError } from "#base/error";
import { hasText } from "#base/text";
import { findPackageDir } from "#project/package-manager";

import type * as LibAppConfig from "@adobe/aio-commerce-lib-app/config";
import type {
  ConfigSource,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";

/** The package name of lib-app. */
export const LIB_APP = "@adobe/aio-commerce-lib-app";
const LIB_CONFIG = "@adobe/aio-commerce-lib-config";

/** The first lib-app release with the `./project` entry point. */
export const MINIMUM_LIB_APP_VERSION = "2.3.0";

/** The lib-app versions `init` installs. */
export const LIB_APP_INSTALL_RANGE = `^${MINIMUM_LIB_APP_VERSION}`;

/** The lib-app versions whose project description this plugin reads: any with `./project` before the next major, prereleases included. */
const SUPPORTED_LIB_APP_RANGE = "<3.0.0-0";

/** Whether a lib-app version is older than the first one with the `./project` entry point, whose prereleases count. */
export function isLibAppTooOld(version: string) {
  return !satisfies(version, `>=${MINIMUM_LIB_APP_VERSION}-0`, {
    includePrerelease: true,
  });
}

/** What the plugin uses from lib-app's `./config` entry point. */
export type LibAppConfigModule = Pick<
  typeof LibAppConfig,
  | "COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS"
  | "COMMERCE_APP_CONFIG_DOMAINS"
  | "hasNamedCommerceAppConfigExports"
  | "parseCommerceAppConfig"
  | "resolveCommerceAppConfig"
  | "validateCommerceAppConfig"
>;

/** What the plugin uses from lib-config, in every version since its encryption key functions. */
export type LibConfigModule = {
  generateEncryptionKey: () => string;
  validateEncryptionKey: (key: string) => void;
};

/** The lib-app the project installed. */
export type LibApp = {
  config: LibAppConfigModule;
  project: {
    describeProject: (
      config: AppConfig,
      source: ConfigSource,
    ) => ProjectDescription;
  };
  version: string;
};

export type AppConfig = ReturnType<
  LibAppConfigModule["validateCommerceAppConfig"]
>;

function errorCode(error: unknown) {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

const INSTALL_HINT = `Run \`aio commerce app init\`, or add ${LIB_APP}@${LIB_APP_INSTALL_RANGE} to the project with its package manager.`;

/**
 * Finds the lib-app that the project at `root` resolves.
 * @throws A {@link CommandError} If the project has none.
 */
function findLibApp(root: string) {
  const packageDir = findPackageDir(root, LIB_APP);

  if (!hasText(packageDir)) {
    throw new CommandError({
      code: "lib-app-not-installed",
      hint: INSTALL_HINT,
      message: `The project has no ${LIB_APP} installed.`,
    });
  }

  const packageJsonPath = join(packageDir, "package.json");

  const { version } = JSON.parse(readFileSync(packageJsonPath, "utf-8")) as {
    version: string;
  };

  // A require from the package's own folder resolves its entry points through its `exports`.
  return {
    packageJsonPath,
    requireFromLibApp: createRequire(packageJsonPath),
    version,
  };
}

/**
 * Checks that the project at `root` has a lib-app the plugin can read, without loading it.
 * @throws A {@link CommandError} If lib-app is missing, older than `./project` or of a newer major.
 */
export function requireUsableLibApp(root: string) {
  const found = findLibApp(root);
  const { requireFromLibApp, version } = found;

  try {
    requireFromLibApp.resolve(`${LIB_APP}/project`);
  } catch (error) {
    if (errorCode(error) !== "ERR_PACKAGE_PATH_NOT_EXPORTED") {
      throw error;
    }

    throw new CommandError(
      {
        code: "lib-app-too-old",
        hint: `Update ${LIB_APP} to ${MINIMUM_LIB_APP_VERSION} or later: add ${LIB_APP}@${LIB_APP_INSTALL_RANGE} with the project's package manager.`,
        message: `The project's ${LIB_APP} ${version} is too old for this command.`,
      },
      { cause: error },
    );
  }

  if (
    !satisfies(version, SUPPORTED_LIB_APP_RANGE, { includePrerelease: true })
  ) {
    throw new CommandError({
      code: "unsupported-lib-app",
      hint: "This plugin reads @adobe/aio-commerce-lib-app 2.x. Update the plugin with `aio plugins update`.",
      message: `The project's ${LIB_APP} ${version} is newer than this plugin supports.`,
    });
  }

  return found;
}

/**
 * Loads `./project` and `./config` from the lib-app that the project at `root` installed.
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read. See {@link requireUsableLibApp}.
 */
export function loadLibApp(root: string): LibApp {
  const { requireFromLibApp, version } = requireUsableLibApp(root);

  return {
    config: requireFromLibApp(`${LIB_APP}/config`),
    project: requireFromLibApp(`${LIB_APP}/project`),
    version,
  };
}

/**
 * Loads lib-config from the install of the project's lib-app, whatever its version.
 * @throws A {@link CommandError} If the project has no lib-app.
 */
export function loadLibConfig(root: string): LibConfigModule {
  const { packageJsonPath } = findLibApp(root);

  return createRequire(packageJsonPath)(LIB_CONFIG);
}

/**
 * Turns an error that lib-app threw while reading the app config into a {@link CommandError}.
 * The project's lib-app has its own copy of lib-core, so the error is matched by name.
 */
export function appConfigError(error: unknown) {
  const isValidationError =
    error instanceof Error && error.name === "CommerceSdkValidationError";

  // SAFETY: lib-core's CommerceSdkValidationError, matched by name, has `display`.
  const display = isValidationError
    ? (error as Error & { display?: (withColor?: boolean) => string }).display
    : undefined;

  return new CommandError(
    {
      code: "invalid-app-config",
      hint: display?.call(error, false),
      message: error instanceof Error ? error.message : String(error),
    },
    { cause: error },
  );
}

/** The app config of the project at `root`, read and validated by its lib-app, with where it comes from. */
export async function readAppConfig(libApp: LibApp, root: string) {
  try {
    const path = await libApp.config.resolveCommerceAppConfig(root);

    if (!hasText(path)) {
      throw new Error("The project has no app.commerce.config file.");
    }

    return {
      config: await libApp.config.parseCommerceAppConfig(root),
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
 * Reads and validates the app config of the project at `root` with its lib-app, whatever its version.
 * @throws A {@link CommandError} If the project has no lib-app, or lib-app can't read the config.
 */
export async function readAppConfigWithAnyLibApp(root: string) {
  const { requireFromLibApp } = findLibApp(root);

  const config: Pick<LibAppConfigModule, "parseCommerceAppConfig"> =
    requireFromLibApp(`${LIB_APP}/config`);

  try {
    return await config.parseCommerceAppConfig(root);
  } catch (error) {
    throw appConfigError(error);
  }
}

/** Describes what the project at `root` needs, with its own lib-app. */
export async function describeProject(root: string) {
  const libApp = loadLibApp(root);

  const { config, source } = await readAppConfig(libApp, root);

  return {
    config,
    description: libApp.project.describeProject(config, source),
    libApp,
  };
}
