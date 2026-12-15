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
import { dirname, relative } from "node:path";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { emphasize } from "@adobe/aio-cli-lib-commerce/output";
import {
  findInstalledPackage,
  getPackageManager,
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";
import {
  CommerceSdkValidationError,
  stringifyError,
} from "@adobe/aio-commerce-lib-core/error";
import aioConfig from "@adobe/aio-lib-core-config";
import { satisfies } from "semver";

import type * as LibAppConfig from "@adobe/aio-commerce-lib-app/config";
import type * as LibAppProject from "@adobe/aio-commerce-lib-app/project";
import type { AsyncReturnType } from "type-fest";

/** The package name of lib-app. */
export const LIB_APP = "@adobe/aio-commerce-lib-app";

/** The package name of the SDK, which `init` installs next to lib-app. */
export const SDK = "@adobe/aio-commerce-sdk";
/** The package name of lib-config. */
const LIB_CONFIG = "@adobe/aio-commerce-lib-config";

/** The first lib-app release with what the plugin needs from it. */
export const MINIMUM_LIB_APP_VERSION = "3.0.0";

/** The lib-app versions `init` installs: 3.x, and the 3.0.0 prereleases while 3.0.0 is not released. */
export const LIB_APP_INSTALL_RANGE = `^${MINIMUM_LIB_APP_VERSION}-0`;

/**
 * Whether a lib-app version, prereleases included, is older than {@link MINIMUM_LIB_APP_VERSION}.
 *
 * @param version - The lib-app version.
 */
export function isLibAppTooOld(version: string) {
  return !satisfies(version, `>=${MINIMUM_LIB_APP_VERSION}-0`, {
    includePrerelease: true,
  });
}

/** What the plugin uses from lib-config, which every lib-config with encryption keys has. */
type LibConfigModule = {
  generateEncryptionKey: () => string;
  validateEncryptionKey: (key: string) => void;
};

/** A `require` from the folder of the project's lib-app, typed for the modules the plugin loads. */
type RequireFromLibApp = {
  (id: `${typeof LIB_APP}/config`): typeof LibAppConfig;
  (id: `${typeof LIB_APP}/project`): typeof LibAppProject;
  (id: typeof LIB_CONFIG): LibConfigModule;
  resolve: NodeJS.RequireResolve;
};

/**
 * Finds the lib-app that `dir` resolves.
 *
 * @returns Its version, and a `require` from its folder, which resolves its entry points, or
 * `undefined` when `dir` resolves none.
 */
function findLibApp(dir: string) {
  const info = findInstalledPackage(dir, LIB_APP);

  if (!info) {
    return;
  }

  const requireFromLibApp: RequireFromLibApp = createRequire(
    info.packageJsonPath,
  );
  return { requireFromLibApp, version: info.version };
}

/**
 * Whether the `package.json` at `root` lists lib-app in its dependencies or devDependencies.
 *
 * @param root - The folder of the `package.json`.
 */
async function declaresLibApp(root: string) {
  const pkg = await new ProjectDraft(root).readPackageJson();
  return LIB_APP in { ...pkg?.dependencies, ...pkg?.devDependencies };
}

/**
 * The error of a project without lib-app. When `package.json` declares lib-app, its next command is
 * the project's install command.
 *
 * @param dir - A folder of the project.
 */
async function createLibAppNotInstalledError(dir: string) {
  const root = ProjectDraft.findRoot(dir) ?? dir;

  if (!(await declaresLibApp(root))) {
    return new CommandError({
      code: "lib-app-not-installed",
      hint: `Add ${LIB_APP}@${LIB_APP_INSTALL_RANGE} with the project's package manager.`,
      message: `The project has no ${LIB_APP} installed.`,
      next: [
        {
          command: ["aio", "commerce", "app", "init"],
          label: "Or set up the project",
        },
      ],
    });
  }

  const packageManager = await getPackageManager(root);
  return new CommandError({
    code: "lib-app-not-installed",
    message: `The project declares ${LIB_APP}, but its dependencies are not installed.`,
    next: [
      { command: packageManager.command("install", []), label: "Install them" },
    ],
  });
}

/**
 * Finds the lib-app that the project at `root` resolves.
 *
 * @throws A {@link CommandError} If the project has none.
 */
async function requireLibApp(root: string) {
  const libApp = findLibApp(root);

  if (!libApp) {
    throw await createLibAppNotInstalledError(root);
  }

  return libApp;
}

/**
 * Loads `./config` from the lib-app that the project at `root` installed, whatever its version.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If the project has no lib-app.
 */
async function loadLibAppConfig(root: string) {
  const libApp = await requireLibApp(root);
  return libApp.requireFromLibApp(`${LIB_APP}/config`);
}

/**
 * Whether the project at `root` has a lib-app the plugin can read, without loading it.
 *
 * @param root - The project root.
 */
export function hasUsableLibApp(root: string) {
  const libApp = findLibApp(root);
  return libApp !== undefined && !isLibAppTooOld(libApp.version);
}

/**
 * Loads `./project` and `./config` from the lib-app that the project at `root` installed.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If lib-app is missing or older than {@link MINIMUM_LIB_APP_VERSION}.
 */
export async function loadLibApp(root: string) {
  const libApp = await requireLibApp(root);

  if (isLibAppTooOld(libApp.version)) {
    throw new CommandError({
      code: "lib-app-too-old",
      message: `The project's ${LIB_APP} ${emphasize(libApp.version)} is too old for this command.`,
      next: [
        {
          command: ["aio", "commerce", "app", "migrate"],
          label: `Upgrade it to ${emphasize(MINIMUM_LIB_APP_VERSION)} or later`,
        },
      ],
    });
  }

  return {
    config: libApp.requireFromLibApp(`${LIB_APP}/config`),
    project: libApp.requireFromLibApp(`${LIB_APP}/project`),
  };
}

/**
 * Loads lib-config from the install of the project's lib-app, whatever its version.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If the project has no lib-app.
 */
export async function loadLibConfig(root: string) {
  const libApp = await requireLibApp(root);
  return libApp.requireFromLibApp(LIB_CONFIG);
}

/** The error of a command run outside an app project. */
const NOT_IN_PROJECT = {
  code: "not-in-project",
  hint: "Run the command inside an app project, which has an app.commerce.config file at its root.",
  message: "This folder is not inside an Adobe Commerce app project.",
} as const;

/**
 * Finds the app config file with the lib-app that `dir` resolves, which looks in `dir` and its
 * parents up to the nearest `package.json`.
 *
 * @param dir - The folder to look from.
 *
 * @returns The path of the file, or `null` when there is none or `dir` resolves no lib-app.
 */
export async function findAppConfigFile(dir: string) {
  const libApp = findLibApp(dir);
  return libApp
    ? await libApp
        .requireFromLibApp(`${LIB_APP}/config`)
        .resolveCommerceAppConfig(dir)
    : null;
}

/**
 * Finds the app config file as {@link findAppConfigFile} does, in a project that must have one.
 *
 * @param dir - The folder to look from.
 *
 * @throws A {@link CommandError} If `dir` resolves no lib-app, or there is no app config file.
 */
export async function requireAppConfigFile(dir: string) {
  const config = await loadLibAppConfig(dir);
  const file = await config.resolveCommerceAppConfig(dir);

  if (file === null) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  return file;
}

/**
 * Whether `dir` is in an app project, for a command that also runs outside one: lib-app finds an
 * app config from `dir`, or the nearest `package.json` declares lib-app without its dependencies
 * installed, which the command then reports instead of acting outside the project.
 *
 * @param dir - The folder to look from.
 */
export async function isInProject(dir: string) {
  const root = ProjectDraft.findRoot(dir);

  if (root === undefined) {
    return false;
  }

  return (
    (await findAppConfigFile(dir)) !== null || (await declaresLibApp(root))
  );
}

/**
 * Changes the working directory to the project root, the folder of the app config file that the
 * project's lib-app finds from the working directory, and reloads aio's config.
 *
 * @param options - `withoutLibApp` enters a project without lib-app too, at the folder of its
 * `package.json`, for a command that reports a missing lib-app instead of failing.
 *
 * @returns The project root.
 * @throws A {@link CommandError} If no folder from the working directory up has a `package.json`,
 * the project has no lib-app and `withoutLibApp` is off, or its lib-app finds no app config.
 */
export async function enterProject(options: { withoutLibApp: boolean }) {
  const cwd = process.cwd();
  const packageRoot = ProjectDraft.findRoot(cwd);

  if (packageRoot === undefined) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  const root =
    options.withoutLibApp && !findLibApp(cwd)
      ? packageRoot
      : dirname(await requireAppConfigFile(cwd));
  process.chdir(root);
  // aio's config reads the `.aio` and `.env` files of the working directory.
  aioConfig.reload();
  return root;
}

/**
 * Turns an error that lib-app threw while reading the app config into a {@link CommandError}.
 *
 * @param error - What lib-app threw.
 */
export function toAppConfigError(error: unknown) {
  if (!(error instanceof CommerceSdkValidationError)) {
    return new CommandError(
      { code: "invalid-app-config", message: stringifyError(error) },
      { cause: error },
    );
  }

  // display() puts the message above the issue tree, and the command error already carries the message.
  const display = error.display(false);
  const hint = display.startsWith(`${error.message}\n`)
    ? display.slice(error.message.length + 1)
    : display;

  return new CommandError(
    { code: "invalid-app-config", hint, message: error.message },
    { cause: error },
  );
}

/**
 * Reads and validates the app config of the project at `root` with its lib-app, whatever its
 * version.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If the project has no lib-app, or lib-app can't read the config.
 */
export async function readAppConfig(root: string) {
  const config = await loadLibAppConfig(root);

  try {
    return await config.parseCommerceAppConfig(root);
  } catch (error) {
    throw toAppConfigError(error);
  }
}

/**
 * Describes what the project at `root` needs, with its own lib-app.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read, no app config,
 * or lib-app can't read it.
 */
export async function describeProject(root: string) {
  const libApp = await loadLibApp(root);
  const path = await libApp.config.resolveCommerceAppConfig(root);

  if (path === null) {
    throw new CommandError(NOT_IN_PROJECT);
  }

  let config: AsyncReturnType<typeof LibAppConfig.parseCommerceAppConfig>;
  let hasNamedExports: boolean;
  try {
    config = await libApp.config.parseCommerceAppConfig(root);
    hasNamedExports =
      await libApp.config.hasNamedCommerceAppConfigExports(root);
  } catch (error) {
    throw toAppConfigError(error);
  }

  return libApp.project.describeProject(config, {
    hasNamedExports,
    path: relative(root, path),
  });
}
