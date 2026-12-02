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

import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { inspect } from "node:util";

import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { stringify } from "yaml";

import { EXTENSION_POINT_ORDER } from "#deprecated/commands/common/extension-points";
import {
  APP_CONFIG_FILE,
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  getExtensionPointFolderPath,
  PACKAGE_NAME,
} from "#deprecated/commands/constants";
import { collectUniqueRuntimeActions } from "#deprecated/commands/generate/actions/config";
import { runGeneration } from "#deprecated/commands/init/lib";
import {
  getActionPath,
  getExtConfigPath,
  getManifestPath,
  getSchemaPath,
} from "#deprecated/commands/utils";

import { makeTemplateFiles } from "./commands";
import { configWithBusinessConfig, minimalValidConfig } from "./config";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

/** The minimum set of files needed for our commands to work (no config file). */
export const EMPTY_PROJECT = makeProjectFiles(null);

/** The minimum set of files needed for our commands to work with a valid config. */
export const MINIMAL_PROJECT = makeProjectFiles(minimalValidConfig);

/** A static config with a named export that must be preserved during generation. */
export const MINIMAL_PROJECT_WITH_NAMED_EXPORT = {
  "app.commerce.config.js": `export default ${JSON.stringify(minimalValidConfig)};\nexport const appConfigVersion = "v1";`,
  "package.json": JSON.stringify({ type: "module" }),
};

/** Project with business configuration schema for testing full generation flows. */
export const BUSINESS_CONFIG_PROJECT = makeProjectFiles(
  configWithBusinessConfig,
);

/** The minimum set of files needed for our commands to work with an invalid config. */
export const INVALID_PROJECT = makeProjectFiles({
  // @ts-expect-error - On purpose, reusable invalid config for testing.
  metadata: { id: "invalid" },
});

/**
 * Creates temp file entries for a project with a config file.
 *
 * @param config - The config to serialize into the config file.
 * @param format - The format of the config file, either CommonJS or ESM. Defaults to CommonJS.
 * @param extras - Any additional files to include in the project, as a record of file paths to contents.
 */
export function makeProjectFiles(
  config: CommerceAppConfigOutputModel | null = null,
  format: "cjs" | "esm" = "esm",
  projectExtras: Record<string, string> = {},
): Record<string, string> {
  const type = format === "esm" ? "module" : "commonjs";
  const packageJson = JSON.stringify({ type });

  if (!config) {
    return {
      "package.json": packageJson,
      ...projectExtras,
    };
  }

  const serialized = inspect(config, { depth: null });
  const fileName =
    format === "esm" ? "app.commerce.config.ts" : "app.commerce.config.js";

  const content =
    format === "esm"
      ? `export default ${serialized}`
      : `module.exports = ${serialized}`;

  return {
    "package.json": packageJson,
    [fileName]: content,
    ...projectExtras,
  };
}

/**
 * Create a string representation of environment variables for use in .env files.
 * @param env The variables to serialize, as a record of variable names to values.
 */
export function envObject(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

/**
 * Creates an entry for an extension point ext.config.yaml with the given actions.
 * @param extensionPointId The extension point ID to create the config for.
 * @param actionNames The names of the SDK actions to include in the config.
 * @param userActions `<package>/<action>` web actions to declare, each with an empty function file.
 */
export function makeExtConfigFile(
  extensionPointId: string,
  actionNames: string[],
  userActions: string[] = [],
) {
  const folder = getExtensionPointFolderPath(extensionPointId);
  const packages: Record<string, { actions: Record<string, object> }> = {};
  const functionFiles: Record<string, string> = {};

  if (actionNames.length > 0 || userActions.length === 0) {
    packages[PACKAGE_NAME] = {
      actions: Object.fromEntries(
        actionNames.map((actionName) => [actionName, {}]),
      ),
    };
  }

  for (const reference of userActions) {
    const [packageName, actionName] = reference.split("/");
    const fn = `actions/${reference}.js`;

    packages[packageName] ??= { actions: {} };
    packages[packageName].actions[actionName] = { function: fn, web: "yes" };
    functionFiles[join(folder, fn)] = "";
  }

  return {
    ...functionFiles,
    [join(folder, "ext.config.yaml")]: stringify({
      runtimeManifest: { packages },
    }),
  };
}

/**
 * Returns the runtime actions a config references from the sections owned by an extension point.
 * @param config The app config.
 * @param extensionPointId Either the extensibility or the backend UI v2 extension point ID.
 */
export function referencedRuntimeActions(
  config: Partial<CommerceAppConfigOutputModel>,
  extensionPointId: string,
) {
  if (extensionPointId === BACKEND_UI_V2_EXTENSION_POINT_ID) {
    return collectUniqueRuntimeActions(config.adminUi);
  }

  const events = [
    ...(config.eventing?.commerce ?? []),
    ...(config.eventing?.external ?? []),
  ].flatMap((source) => source.events);

  return [
    ...new Set([
      ...events.flatMap((event) => event.runtimeActions),
      ...(config.webhooks ?? []).flatMap((entry) =>
        "runtimeAction" in entry ? [entry.runtimeAction] : [],
      ),
    ]),
  ];
}

/** The extension points in the order app.config.yaml requires. */
export const ORDERED_EXTENSION_POINTS = [
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
];

/**
 * Creates an entry for an app.config.yaml with the given extension points (and their `$include`), in the given order.
 * @param extensionPointIds The extension point IDs to list.
 */
export function makeAppConfigFile(extensionPointIds: string[]) {
  return {
    [APP_CONFIG_FILE]: stringify({
      extensions: Object.fromEntries(
        extensionPointIds.map((extensionPointId) => [
          extensionPointId,
          { $include: getExtConfigPath(extensionPointId) },
        ]),
      ),
    }),
  };
}

/** Absolute path to a generated extensibility action file inside a temp project. */
export function extensibilityActionFile(tempDir: string, actionName: string) {
  return join(
    tempDir,
    getActionPath(EXTENSIBILITY_EXTENSION_POINT_ID, actionName),
  );
}

/** Absolute path to a generated business configuration action file inside a temp project. */
export function businessConfigActionFile(tempDir: string, actionName: string) {
  return join(
    tempDir,
    getActionPath(CONFIGURATION_EXTENSION_POINT_ID, actionName),
  );
}

/** Absolute path to the generated app manifest file inside a temp project. */
export function generatedManifestFile(tempDir: string) {
  return join(tempDir, getManifestPath());
}

/** Absolute path to the generated configuration schema file inside a temp project. */
export function generatedSchemaFile(tempDir: string) {
  return join(tempDir, getSchemaPath());
}

/** Adds an app.config.yaml including every ext.config.yaml in the files, unless one is already given. */
function withDefaultAppConfig(files: Record<string, string>) {
  if (APP_CONFIG_FILE in files) {
    return files;
  }

  const extensionPointIds = EXTENSION_POINT_ORDER.filter(
    (extensionPointId) => getExtConfigPath(extensionPointId) in files,
  );

  return extensionPointIds.length > 0
    ? { ...files, ...makeAppConfigFile(extensionPointIds) }
    : files;
}

/**
 * Scaffolds a temp project with the given files and runs the callback with
 * the tempDir as the current working directory.
 */
export async function withTempProject(
  files: Record<string, string>,
  callback: (tempDir: string) => void | Promise<void>,
) {
  await withTempFiles(withDefaultAppConfig(files), async (tempDir) => {
    // Point process.cwd() at the temp project instead of a real chdir: a real
    // chdir can strand the process on a deleted directory if a test is
    // interrupted mid-run, cascading ENOENT into unrelated tests.
    const originalCwd = process.cwd;
    process.cwd = () => tempDir;
    try {
      await callback(tempDir);
    } finally {
      process.cwd = originalCwd;
    }
  });
}

/**
 * Scaffolds an EMPTY_PROJECT with action templates, chdir's into it, runs
 * `runGeneration`, then yields the tempDir path to the caller for assertions.
 */
export async function withGeneratedProject(
  config: CommerceAppConfigOutputModel,
  assertions: (tempDir: string) => void | Promise<void>,
) {
  await withTempProject(
    { ...EMPTY_PROJECT, ...makeTemplateFiles() },
    async (tempDir) => {
      await runGeneration(config, "npx", tempDir);
      await assertions(tempDir);
    },
  );
}

const FIXTURES_DIR = new URL(".", import.meta.url).pathname;

/** Reads the files of a fixture folder under `test/fixtures` into a record of relative paths to contents. */
export async function fixtureFiles(folder: string) {
  const dir = join(FIXTURES_DIR, folder);
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)));

  const contents = await Promise.all(
    paths.map((path) => readFile(join(dir, path), "utf8")),
  );
  return Object.fromEntries(
    paths.map((path, index) => [path, contents[index]]),
  ) as Record<string, string>;
}
