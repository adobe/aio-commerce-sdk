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
import { join } from "node:path";

import { set } from "es-toolkit/compat";
import { generateCode, parseModule } from "magicast";
import { getDefaultExportOptions } from "magicast/helpers";

import { formatNewFile, readProjectPackageJson } from "#lib/files";
import {
  appConfigError,
  LIB_APP,
  loadLibApp,
  loadLibAppConfig,
} from "#lib/project";

import type { ProxifiedModule } from "magicast";
import type { PackageJson } from "#lib/files";
import type { Log } from "#lib/output/log";

/** The base name of an app config file, without its extension. */
export const CONFIG_NAME = "app.commerce.config";

/** The formats of an app config file, as `init --format` names them: TypeScript, an ES module and a CommonJS module. */
export const APP_CONFIG_FORMATS = ["ts", "esm", "cjs"] as const;

/** A format of an app config file. */
export type AppConfigFormat = (typeof APP_CONFIG_FORMATS)[number];

/** The description of a new app config, for the user to replace. */
const PLACEHOLDER_DESCRIPTION =
  "A custom Adobe Commerce application. Fill description for your app.";

/** The name of a new app config file in a format. It has the `.js` extension when that extension has the format in its package. */
function appConfigFileName(
  format: AppConfigFormat,
  pkg: PackageJson | undefined,
) {
  const isModule = pkg?.type === "module";

  switch (format) {
    case "cjs": {
      return isModule ? "app.commerce.config.cjs" : "app.commerce.config.js";
    }

    case "esm": {
      return isModule ? "app.commerce.config.js" : "app.commerce.config.mjs";
    }

    default: {
      return "app.commerce.config.ts";
    }
  }
}

/** The source of a new app config file that exports `config` in `format`. */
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
  return Object.entries(defaults).map(([value, { label }]) => ({
    label,
    value,
  }));
}

/**
 * Writes a new app config file to the project at `root`, with the app's name and the chosen
 * domains' defaults.
 *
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

  const defaults = new Map(
    Object.entries(libApp.config.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS),
  );

  for (const domain of answers.domains) {
    set(config, domain.split("."), defaults.get(domain)?.value);
  }

  try {
    libApp.config.validateCommerceAppConfig(config);
  } catch (error) {
    throw appConfigError(error);
  }

  const name = appConfigFileName(
    answers.format,
    await readProjectPackageJson(root),
  );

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
  const id = appId(name);
  let module: ProxifiedModule;
  try {
    // magicast throws for a default export it can't edit, the assignment for a missing `metadata`.
    module = parseModule(source);
    const { metadata } = getDefaultExportOptions(module);
    metadata.displayName = name;
    metadata.id = id;
  } catch {
    return false;
  }

  const { code } = generateCode(module);
  await writeFile(path, code.endsWith("\n") ? code : `${code}\n`);
  return true;
}
