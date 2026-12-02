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
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { generateCode, parseModule } from "magicast";
import { getDefaultExportOptions } from "magicast/helpers";

import { LIB_APP } from "#project/lib-app";

/** The formats of an app config file, as `init --format` names them: TypeScript, an ES module and a CommonJS module. */
export const APP_CONFIG_FORMATS = ["ts", "esm", "cjs"] as const;

/** A format of an app config file. */
export type AppConfigFormat = (typeof APP_CONFIG_FORMATS)[number];

const APP_CONFIG_NAME = "app.commerce.config";

/**
 * The extensions lib-app loads the app config from, in the order it looks for them, with the
 * format of a file with each. A `.js` file has the module type of its package.
 */
const APP_CONFIG_EXTENSIONS: [string, AppConfigFormat | undefined][] = [
  ["js", undefined],
  ["cjs", "cjs"],
  ["mjs", "esm"],
  ["ts", "ts"],
  ["mts", "ts"],
  ["cts", "ts"],
];

/** The names lib-app loads the app config from, in the order it looks for them. */
export const APP_CONFIG_FILES = APP_CONFIG_EXTENSIONS.map(
  ([extension]) => `${APP_CONFIG_NAME}.${extension}`,
);

function extensionFormat(
  format: AppConfigFormat | undefined,
  isModule: boolean,
): AppConfigFormat {
  return format ?? (isModule ? "esm" : "cjs");
}

/** The name of the folder's `app.commerce.config` file, or `undefined` when it has none. */
export function findAppConfigFile(dir: string) {
  return APP_CONFIG_FILES.find((name) => existsSync(join(dir, name)));
}

/**
 * The format of an app config file.
 * @param isModule - Whether its package is an ES module.
 */
export function appConfigFormat(file: string, isModule: boolean) {
  const [, format] =
    APP_CONFIG_EXTENSIONS.find(
      ([extension]) => file === `${APP_CONFIG_NAME}.${extension}`,
    ) ?? [];

  return extensionFormat(format, isModule);
}

/**
 * The name of a new app config file: the first one lib-app looks for that has the format.
 * @param isModule - Whether its package is an ES module.
 */
export function appConfigFileName(format: AppConfigFormat, isModule: boolean) {
  const [extension] =
    APP_CONFIG_EXTENSIONS.find(
      ([, fileFormat]) => extensionFormat(fileFormat, isModule) === format,
    ) ?? [];

  return `${APP_CONFIG_NAME}.${extension}`;
}

/** The source of an app config file. */
export function renderAppConfig(config: object, format: AppConfigFormat) {
  const value = JSON.stringify(config, null, 2);

  const lines =
    format === "cjs"
      ? [
          `const { defineConfig } = require("${LIB_APP}/config");`,
          "",
          `module.exports = defineConfig(${value});`,
        ]
      : [
          `import { defineConfig } from "${LIB_APP}/config";`,
          "",
          `export default defineConfig(${value});`,
        ];

  return `${lines.join("\n")}\n`;
}

const SPACES = / /gu;

/** The id of an app with this display name. */
export function appId(name: string) {
  return name.toLowerCase().replace(SPACES, "-");
}

/**
 * Sets the display name and the id of the app in its config file, keeping the rest of the file.
 * @returns Whether it could edit the file, which needs a default export of an object literal, or of `defineConfig` with one.
 */
export async function renameApp(root: string, name: string) {
  const file = findAppConfigFile(root);

  if (!file) {
    return false;
  }

  const path = join(root, file);

  try {
    const module = parseModule(await readFile(path, "utf-8"));

    const { metadata } = getDefaultExportOptions(module);

    metadata.displayName = name;
    metadata.id = appId(name);

    const { code } = generateCode(module);

    await writeFile(path, code.endsWith("\n") ? code : `${code}\n`);

    return true;
  } catch {
    return false;
  }
}
