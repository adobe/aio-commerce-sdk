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

import { readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";

import { set } from "es-toolkit/compat";
import { generateCode, parseModule } from "magicast";
import { getDefaultExportOptions } from "magicast/helpers";

import { formatNewFile, readPackageJson } from "#project/files";
import {
  appConfigError,
  LIB_APP,
  loadLibApp,
  loadLibAppConfig,
} from "#project/lib-app";

import type { ProxifiedModule } from "magicast";
import type { Log } from "#output/log";

/** The formats of an app config file, as `init --format` names them: TypeScript, an ES module and a CommonJS module. */
export const APP_CONFIG_FORMATS = ["ts", "esm", "cjs"] as const;

/** A format of an app config file. */
export type AppConfigFormat = (typeof APP_CONFIG_FORMATS)[number];

const PLACEHOLDER_DESCRIPTION =
  "A custom Adobe Commerce application. Fill description for your app.";

/** The formats of the extensions that have one format whatever the package's module type. */
const MODULE_FORMATS = new Map<string, AppConfigFormat>([
  [".cjs", "cjs"],
  [".mjs", "esm"],
]);

/**
 * The format of an app config file, from its extension. A `.js` file has the module type of its package.
 *
 * @param path - The path of the file.
 * @param isModule - Whether its package is an ES module.
 */
export function appConfigFormat(path: string, isModule: boolean) {
  const extension = extname(path);

  if (extension === ".js") {
    return isModule ? "esm" : "cjs";
  }

  return MODULE_FORMATS.get(extension) ?? "ts";
}

/**
 * The name of a new app config file in a format. It has the `.js` extension when that extension
 * has the format in its package.
 *
 * @param format - The format of the file.
 * @param isModule - Whether its package is an ES module.
 */
function appConfigFileName(format: AppConfigFormat, isModule: boolean) {
  const extensions: Record<AppConfigFormat, string> = {
    cjs: isModule ? "cjs" : "js",
    esm: isModule ? "js" : "mjs",
    ts: "ts",
  };

  return `app.commerce.config.${extensions[format]}`;
}

/**
 * The source of an app config file.
 *
 * @param config - The app config.
 * @param format - The format of the file.
 */
function renderAppConfig(
  config: Record<string, unknown>,
  format: AppConfigFormat,
) {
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

/** The id of an app with this display name. */
function appId(name: string) {
  return name.toLowerCase().replaceAll(" ", "-");
}

/**
 * The features that the project's lib-app offers to start an app config with.
 *
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read.
 */
export function appConfigDomains(root: string) {
  const defaults = loadLibApp(root).config.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS;
  return Object.entries(defaults).map(([value, entry]) => ({
    label: entry?.label ?? value,
    value,
  }));
}

/**
 * Writes a new app config file to the project at `root`: the metadata of the app's name and the
 * default value of each domain, validated by the project's lib-app, in a file named for the format
 * and the package's module type, formatted with the project's prettier config.
 *
 * @param root - The project root.
 * @param answers - The app's name, the file's format and the domains to start with.
 * @param log - Where it prints the file for people.
 * @throws A {@link CommandError} If the project has no lib-app the plugin can read, or lib-app finds the config invalid.
 */
export async function createAppConfig(
  root: string,
  answers: { domains: string[]; format: AppConfigFormat; name: string },
  log: Log,
) {
  const libApp = loadLibApp(root);
  const config: Record<string, unknown> = {
    metadata: {
      description: PLACEHOLDER_DESCRIPTION,
      displayName: answers.name,
      id: appId(answers.name),
      version: "1.0.0",
    },
  };

  const defaults: Record<string, { value: unknown } | undefined> =
    libApp.config.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS;

  for (const domain of answers.domains) {
    set(config, domain.split("."), defaults[domain]?.value);
  }

  try {
    libApp.config.validateCommerceAppConfig(config);
  } catch (error) {
    throw appConfigError(error);
  }

  const pkg = await readPackageJson(root);
  const name = appConfigFileName(answers.format, pkg?.type === "module");
  const path = join(root, name);

  log.info.tight(`Creating ${name}...`);
  await writeFile(
    path,
    await formatNewFile(path, renderAppConfig(config, answers.format)),
  );

  log.success.tight(`Created ${name}`);
}

/**
 * Sets the display name and the id of the app in the project's app config file, keeping the rest
 * of the file. The file must export by default an object literal, or `defineConfig` of one.
 *
 * @param root - The project root.
 * @param name - The app's display name.
 * @returns Whether it could edit the file.
 * @throws A {@link CommandError} If the project has no lib-app.
 */
export async function renameApp(root: string, name: string) {
  const path = await loadLibAppConfig(root).resolveCommerceAppConfig(root);

  if (path === null) {
    return false;
  }

  const source = await readFile(path, "utf-8");
  let module: ProxifiedModule;
  try {
    module = parseModule(source);
    const { metadata } = getDefaultExportOptions(module);
    metadata.displayName = name;
    metadata.id = appId(name);
  } catch {
    return false;
  }

  const { code } = generateCode(module);
  await writeFile(path, code.endsWith("\n") ? code : `${code}\n`);
  return true;
}
