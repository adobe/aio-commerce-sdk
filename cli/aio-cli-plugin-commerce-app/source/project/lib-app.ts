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

import { getPackageInfoSync } from "local-pkg";
import { satisfies } from "semver";

import { CommandError } from "#base/error";

import type * as LibAppConfig from "@adobe/aio-commerce-lib-app/config";
import type {
  ConfigSource,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";

export const LIB_APP = "@adobe/aio-commerce-lib-app";

/** The package name of the SDK, which `init` installs next to lib-app. */
export const SDK = "@adobe/aio-commerce-sdk";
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
  // lib-app's `./project` types entry declares only its types, not describeProject, so its signature is written here.
  project: {
    describeProject: (
      config: ReturnType<typeof LibAppConfig.validateCommerceAppConfig>,
      source: ConfigSource,
    ) => ProjectDescription;
  };
};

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
    // A lib-app without `./project`, too old or broken, is installed again.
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
