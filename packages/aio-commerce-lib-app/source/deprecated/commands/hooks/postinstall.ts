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
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import {
  getProjectRootDirectory,
  loadPackageJson,
} from "@aio-commerce-sdk/scripting-utils/project";
import consola from "consola";
import { parse } from "yaml";

import { ensureExtensionPointsOrder } from "#deprecated/commands/common/extension-points";
import {
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
} from "#deprecated/commands/constants";
import { run as generateActions } from "#deprecated/commands/generate/actions/main";
import { run as generateManifest } from "#deprecated/commands/generate/manifest/main";
import { run as generateSchema } from "#deprecated/commands/generate/schema/main";
import { getExtConfigPath, loadAppManifest } from "#deprecated/commands/utils";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

/** The hook commands that `aio commerce app sync` writes. */
const PLUGIN_HOOK_COMMAND = "aio commerce app hooks";
const POSTINSTALL_COMMAND = "aio-commerce-lib-app hooks postinstall";
const COMMAND_SEPARATOR = " && ";
const COMMAND_SEPARATOR_PATTERN = /\s*&&\s*/u;
const SHELL_OPERATOR_PATTERN = /[;|&]/u;

function isOwnCommand(command: string) {
  return command.includes(POSTINSTALL_COMMAND);
}

/**
 * Whether the `aio commerce app` plugin manages the project, which it shows by writing its own hook
 * commands into an `ext.config.yaml`.
 * @param projectRoot - Resolved project root.
 */
async function isManagedByPlugin(projectRoot: string) {
  const paths = [
    BACKEND_UI_V2_EXTENSION_POINT_ID,
    CONFIGURATION_EXTENSION_POINT_ID,
    EXTENSIBILITY_EXTENSION_POINT_ID,
  ].flatMap((id) => {
    const path = join(projectRoot, getExtConfigPath(id));

    return existsSync(path) ? [path] : [];
  });

  const extConfigs = await Promise.all(
    paths.map(async (path) => parse(await readFile(path, "utf-8"))),
  );

  return extConfigs.some((extConfig) =>
    Object.values(extConfig?.hooks ?? {}).some(
      (command) =>
        typeof command === "string" && command.includes(PLUGIN_HOOK_COMMAND),
    ),
  );
}

/**
 * Removes this hook's command from the `postinstall` script, and the script when nothing else is left in it.
 * @param projectRoot - Resolved project root containing package.json.
 * @returns False when the command shares a segment of the `&&` chain with other shell commands, which stay untouched.
 */
async function removePostinstallScript(projectRoot: string) {
  const pkg = await loadPackageJson(projectRoot);

  if (pkg === null) {
    return true;
  }

  const commands = (pkg.content.scripts?.postinstall ?? "").split(
    COMMAND_SEPARATOR_PATTERN,
  );

  if (
    commands.some(
      (command) =>
        isOwnCommand(command) && SHELL_OPERATOR_PATTERN.test(command),
    )
  ) {
    return false;
  }

  const remaining = commands
    .filter((command) => !isOwnCommand(command))
    .join(COMMAND_SEPARATOR);

  const scripts = Object.fromEntries(
    Object.entries({ ...pkg.content.scripts, postinstall: remaining }).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined &&
        (entry[0] !== "postinstall" || remaining !== ""),
    ),
  );

  pkg.update({ scripts });

  await pkg.save();

  return true;
}

/**
 * Regenerates project artifacts after dependencies are installed.
 * @param appManifest - Validated app configuration used for generation.
 * @param projectRoot - Resolved project root where artifacts are generated.
 * @param templatesDir - Optional directory containing generation templates.
 */
export async function run(
  appManifest: CommerceAppConfigOutputModel,
  projectRoot: string,
  templatesDir?: string,
) {
  await generateActions(appManifest, projectRoot, templatesDir);

  await generateManifest(appManifest, projectRoot);

  await generateSchema(appManifest, projectRoot);

  await ensureExtensionPointsOrder(projectRoot);
}

/** Runs the postinstall hook */
export async function exec() {
  consola.debug("Running lib-app postinstall hook");

  try {
    const projectRoot = await getProjectRootDirectory();

    if (await isManagedByPlugin(projectRoot)) {
      if (await removePostinstallScript(projectRoot)) {
        consola.info(
          "The aio commerce app plugin manages this project, so the postinstall hook removed itself from package.json.",
        );
      } else {
        consola.warn(
          `The aio commerce app plugin manages this project. Remove "${POSTINSTALL_COMMAND}" from the postinstall script in package.json.`,
        );
      }

      return;
    }

    const appManifest = await loadAppManifest(projectRoot);

    await run(appManifest, projectRoot);
  } catch (error) {
    if (error instanceof CommerceSdkValidationError) {
      consola.error(error.display());
    } else {
      consola.error(error);
    }

    process.exit(1);
  }
}
