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
import { extname, join, relative } from "node:path";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { set } from "es-toolkit/compat";
import { generateCode, parseModule } from "magicast";
import { getDefaultExportOptions } from "magicast/helpers";
import * as v from "valibot";

import { CommandError } from "#base/error";
import { formatNewFile } from "#project/files";
import { LIB_APP, loadLibApp, loadLibAppConfig } from "#project/lib-app";
import { readProjectPackageJson } from "#project/package-json";
import { NOT_IN_PROJECT } from "#project/root";

import type { ProxifiedModule } from "magicast";
import type { Log } from "#output/log";
import type { PackageJson } from "#project/package-json";

/** The formats of an app config file, as `init --format` names them: TypeScript, an ES module and a CommonJS module. */
export const APP_CONFIG_FORMATS = ["ts", "esm", "cjs"] as const;

/** A format of an app config file. */
export type AppConfigFormat = (typeof APP_CONFIG_FORMATS)[number];

const PLACEHOLDER_DESCRIPTION =
  "A custom Adobe Commerce application. Fill description for your app.";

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

// The project's lib-app has its own copy of lib-core, so the error is matched by its name, not its class.
const ValidationErrorSchema = v.object({
  display: v.function(),
  name: v.literal("CommerceSdkValidationError"),
});

/** Turns an error that lib-app threw while reading the app config into a {@link CommandError}. */
function appConfigError(error: unknown) {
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
    // magicast throws for a file it can't parse, or a default export that isn't an object literal
    // or `defineConfig` of one. A config without `metadata` throws on the assignment.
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
