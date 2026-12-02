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

import { createRequire } from "node:module";
import { dirname, extname, relative } from "node:path";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { findUp } from "@aio-commerce-sdk/scripting-utils/project";
import { getPackageInfoSync } from "local-pkg";
import { satisfies } from "semver";
import * as v from "valibot";

import { CommandError } from "#lib/errors";

import type * as LibAppConfig from "@adobe/aio-commerce-lib-app/config";
import type {
  ConfigSource,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";
import type { PackageJson } from "#lib/files";

/** The package name of lib-app. */
export const LIB_APP = "@adobe/aio-commerce-lib-app";

/** The package name of the SDK, which `init` installs next to lib-app. */
export const SDK = "@adobe/aio-commerce-sdk";
/** The package name of lib-config. */
const LIB_CONFIG = "@adobe/aio-commerce-lib-config";

/** The first lib-app release with the `./project` entry point. */
export const MINIMUM_LIB_APP_VERSION = "2.3.0";

/** The lib-app versions `init` installs. */
export const LIB_APP_INSTALL_RANGE = `^${MINIMUM_LIB_APP_VERSION}`;

/** Whether a lib-app version, prereleases included, is older than {@link MINIMUM_LIB_APP_VERSION}. */
export function isLibAppTooOld(version: string) {
  return !satisfies(version, `>=${MINIMUM_LIB_APP_VERSION}-0`, {
    includePrerelease: true,
  });
}

/** What the plugin uses from lib-config, in every version since its encryption key functions. */
type LibConfigModule = {
  generateEncryptionKey: () => string;
  validateEncryptionKey: (key: string) => void;
};

/** The lib-app the project installed. */
type LibApp = {
  config: typeof LibAppConfig;
  project: {
    describeProject: (
      config: ReturnType<typeof LibAppConfig.validateCommerceAppConfig>,
      source: ConfigSource,
    ) => ProjectDescription;
  };
};

/** The hint of a project without a lib-app the plugin can read. */
const INSTALL_HINT = `Run \`aio commerce app init\`, or add ${LIB_APP}@${LIB_APP_INSTALL_RANGE} to the project with its package manager.`;

/**
 * Finds the lib-app that `dir` resolves.
 *
 * @returns Its version, and a `require` from its folder, which resolves its entry points, or
 * `undefined` when `dir` resolves none.
 */
function findLibApp(dir: string) {
  const info = getPackageInfoSync(LIB_APP, { paths: [dir] });
  return (
    info && {
      requireFromLibApp: createRequire(info.packageJsonPath),
      version: info.version,
    }
  );
}

/**
 * Finds the lib-app that the project at `root` resolves.
 *
 * @throws A {@link CommandError} If the project has none.
 */
function requireLibApp(root: string) {
  const libApp = findLibApp(root);

  if (!libApp) {
    throw new CommandError({
      code: "lib-app-not-installed",
      hint: INSTALL_HINT,
      message: `The project has no ${LIB_APP} installed.`,
    });
  }

  return libApp;
}

/** Loads `./config` with a `require` from lib-app's folder. */
function loadConfigEntry(
  requireFromLibApp: NodeJS.Require,
): typeof LibAppConfig {
  return requireFromLibApp(`${LIB_APP}/config`);
}

/** Loads `./config` from the lib-app that `dir` resolves, whatever its version, or `undefined` when it resolves none. */
export function findLibAppConfig(dir: string) {
  const libApp = findLibApp(dir);
  return libApp === undefined
    ? undefined
    : loadConfigEntry(libApp.requireFromLibApp);
}

/**
 * Loads `./config` from the lib-app that the project at `root` installed, whatever its version.
 *
 * @throws A {@link CommandError} If the project has no lib-app.
 */
export function loadLibAppConfig(root: string) {
  return loadConfigEntry(requireLibApp(root).requireFromLibApp);
}

/** Whether the project at `root` has a lib-app the plugin can read, without loading it. */
export function hasUsableLibApp(root: string) {
  const libApp = findLibApp(root);

  if (!libApp) {
    return false;
  }

  try {
    libApp.requireFromLibApp.resolve(`${LIB_APP}/project`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads `./project` and `./config` from the lib-app that the project at `root` installed.
 *
 * @throws A {@link CommandError} If lib-app is missing or older than `./project`.
 */
export function loadLibApp(root: string): LibApp {
  const libApp = requireLibApp(root);
  let project: LibApp["project"];
  try {
    project = libApp.requireFromLibApp(`${LIB_APP}/project`);
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        "code" in error &&
        error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED"
      )
    ) {
      throw error;
    }

    throw new CommandError(
      {
        code: "lib-app-too-old",
        hint: `Update ${LIB_APP} to ${MINIMUM_LIB_APP_VERSION} or later: add ${LIB_APP}@${LIB_APP_INSTALL_RANGE} with the project's package manager.`,
        message: `The project's ${LIB_APP} ${libApp.version} is too old for this command.`,
      },
      { cause: error },
    );
  }

  return { config: loadConfigEntry(libApp.requireFromLibApp), project };
}

/**
 * Loads lib-config from the install of the project's lib-app, whatever its version.
 *
 * @throws A {@link CommandError} If the project has no lib-app.
 */
export function loadLibConfig(root: string): LibConfigModule {
  return requireLibApp(root).requireFromLibApp(LIB_CONFIG);
}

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
