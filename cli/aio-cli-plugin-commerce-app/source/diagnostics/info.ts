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

import { readdir } from "node:fs/promises";
import { release as osRelease, type as osType } from "node:os";
import { join, relative } from "node:path";

import { load } from "@adobe/aio-cli-lib-app-config";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { WEB_ACTION_VALUES } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import {
  detectPackageManager,
  getInstalledPackageVersion,
} from "@aio-commerce-sdk/scripting-utils/project";
import { isPlainObject } from "es-toolkit";
import * as v from "valibot";

import { readWorkspace } from "#aio/config";
import { toCommandError } from "#base/command";
import { latestRunId } from "#cams/lifecycle";
import { localChecks } from "#diagnostics/checks";
import { diagnoseLive } from "#diagnostics/live-checks";
import { appConfigFormat } from "#project/app-config-file";
import { readPackageJson } from "#project/files";
import { findAppConfigFile, parseAppConfig } from "#project/lib-app";
import { APP_CONFIG_PATH } from "#sync/app-config";
import { invalidFile } from "#sync/documents";

import type { Config } from "@oclif/core";
import type { Check, CheckStatus } from "#diagnostics/checks";
import type { LiveDiagnosis } from "#diagnostics/live-checks";

const LIBRARY_PREFIX = "@adobe/aio-commerce-";

/** The `aio commerce` plugins whose versions `info` reports. */
const COMMERCE_PLUGINS = [
  "@adobe/aio-cli-plugin-commerce",
  "@adobe/aio-cli-plugin-commerce-app",
];

/** The plugin types that `aio info` lists, in its order. */
const AIO_PLUGIN_TYPES = ["core", "user", "link"];

/** The OS, the aio version and its plugins, as `aio info` lists them. */
function readAioInfo(config: Config) {
  // `aio info` lists the top-level plugins by name, grouped by type.
  const sorted = [...config.plugins.values()]
    .filter((plugin) => !plugin.parent)
    .toSorted((left, right) => (left.name < right.name ? -1 : 1));
  const plugins = AIO_PLUGIN_TYPES.flatMap((type) =>
    sorted.filter((plugin) => plugin.type === type),
  ).map(({ name, type, version }) => ({ name, type, version }));

  return {
    os: `${osType()} ${osRelease()}`,
    plugins,
    version: config.plugins.get("@adobe/aio-cli")?.version,
  };
}

/** Every `@adobe/aio-commerce-*` package that the project declares or has in `node_modules`, with the version it resolves. */
async function readLibraries(root: string) {
  const pkg = await readPackageJson(root);
  const declared = Object.keys({
    ...pkg?.dependencies,
    ...pkg?.devDependencies,
  });

  const installed = await readdir(join(root, "node_modules", "@adobe"))
    .then((folders) => folders.map((folder) => `@adobe/${folder}`))
    .catch(() => []);

  const names = [...new Set([...declared, ...installed])]
    .filter((name) => name.startsWith(LIBRARY_PREFIX))
    .toSorted();

  const versions = await Promise.all(
    names.map(
      async (name) =>
        [name, await getInstalledPackageVersion(name, root)] as const,
    ),
  );

  const libraries: Record<string, string> = {};

  for (const [name, version] of versions) {
    if (version) {
      libraries[name] = version;
    }
  }

  return libraries;
}

/**
 * Adds to `counts` how many items each list of objects in `value` has, by path. Lists of plain
 * values, such as `env: ["paas"]`, are values and are not counted.
 */
function countItems(
  value: unknown,
  path: string,
  counts: Record<string, number>,
) {
  if (Array.isArray(value)) {
    const items = value.filter(isPlainObject);

    if (items.length > 0) {
      counts[path] = (counts[path] ?? 0) + items.length;
    }

    for (const item of items) {
      countItems(item, `${path}[]`, counts);
    }

    return;
  }

  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      countItems(child, path ? `${path}.${key}` : key, counts);
    }
  }
}

/** The domains the app config has and how many items each of its lists has, without any value. */
function summarizeAppConfig(config: Record<string, unknown>) {
  const domains = Object.keys(config)
    .filter((key) => key !== "metadata" && config[key] !== undefined)
    .toSorted();

  const counts: Record<string, number> = {};

  for (const domain of domains) {
    countItems(config[domain], domain, counts);
  }

  return { counts, domains };
}

const ActionSchema = v.looseObject({ web: v.optional(v.unknown()) });
const AppBuilderConfigSchema = v.looseObject({
  all: v.record(
    v.string(),
    v.looseObject({
      manifest: v.optional(
        v.looseObject({
          full: v.optional(
            v.looseObject({
              packages: v.optional(
                v.record(
                  v.string(),
                  v.looseObject({
                    actions: v.optional(v.record(v.string(), ActionSchema)),
                  }),
                ),
              ),
            }),
          ),
        }),
      ),
    }),
  ),
});

/**
 * The extension points, packages and action names of the App Builder app, and whether each action
 * is a web action, as `aio app info` reads them.
 *
 * @throws A {@link CommandError} If the App Builder config is invalid.
 */
async function readExtensionPoints() {
  let config: unknown;
  try {
    // aio's loader reads the app of the working directory, which is the project root.
    config = await load({ allowNoImpl: true, validateAppConfig: true });
  } catch (error) {
    throw invalidFile(APP_CONFIG_PATH, stringifyError(error), error);
  }

  const { all } = parseOrThrow(
    AppBuilderConfigSchema,
    config,
    "The App Builder config is invalid.",
  );

  return Object.entries(all).map(([id, extension]) => ({
    id,
    packages: Object.entries(extension.manifest?.full?.packages ?? {}).map(
      ([name, pkg]) => ({
        actions: Object.entries(pkg.actions ?? {}).map(
          ([action, settings]) => ({
            name: action,
            web: WEB_ACTION_VALUES.has(settings.web),
          }),
        ),
        name,
      }),
    ),
  }));
}

/**
 * What `info` shows of CAMS, from what the live checks read: the association of the workspace,
 * the app's status and the ids of its latest installation and uninstallation runs.
 *
 * @throws The error that kept the live checks from reading the association or its extension.
 */
async function readCams({ cams }: LiveDiagnosis) {
  if (cams.kind === "not-associated") {
    return { associated: false as const };
  }

  if (cams.kind === "unreadable") {
    throw toCommandError(cams.error);
  }

  const { association, extension } = cams;
  return {
    associated: true as const,
    extensionId: association.extensionId,
    instance: association.instance,
    latestRuns: {
      install: await latestRunId(association, "install", extension),
      uninstall: await latestRunId(association, "uninstall", extension),
    },
    status: extension.currentStatus,
    version: extension.currentVersion,
  };
}

/** The id of the app's latest upgrade run, or `undefined` when it has none or isn't associated. */
async function readLatestUpgradeRunId({ cams }: LiveDiagnosis) {
  return cams.kind === "associated"
    ? await latestRunId(cams.association, "upgrade", cams.extension)
    : undefined;
}

/** How many checks ended with each status, and the ones that did not pass. */
function summarizeChecks(checks: Check[]) {
  const counts: Record<CheckStatus, number> = {
    fail: 0,
    pass: 0,
    skip: 0,
    warn: 0,
  };

  for (const { status } of checks) {
    counts[status] += 1;
  }

  return {
    counts,
    problems: checks
      .filter(({ status }) => status === "fail" || status === "warn")
      .map(({ message, name, status }) => ({ message, name, status })),
  };
}

/**
 * The format of the app config file.
 *
 * @param root - The project root.
 * @param appConfigFile - The path of the app config file.
 */
async function readAppConfigFormat(root: string, appConfigFile: string) {
  const pkg = await readPackageJson(root);
  return appConfigFormat(appConfigFile, pkg?.type === "module");
}

/**
 * The ids of the org, the project and the workspace that aio's config selects.
 *
 * @returns A settled result, rejected when aio's config selects no workspace.
 */
function readWorkspaceIds() {
  try {
    const { orgId, projectId, workspaceId } = readWorkspace();
    return {
      status: "fulfilled",
      value: { orgId, projectId, workspaceId },
    } satisfies PromiseSettledResult<unknown>;
  } catch (error) {
    return {
      reason: error,
      status: "rejected",
    } satisfies PromiseSettledResult<unknown>;
  }
}

/**
 * What `aio commerce app info` collects about the plugins, the system, the project and its app.
 * Each fact that can fail to be read is a settled result.
 *
 * @param root - The project root.
 * @param config - The configuration of the running CLI, with its plugins.
 */
export async function collectInfo(root: string, config: Config) {
  const appConfigPath = await findAppConfigFile(root);
  const appConfigFile =
    appConfigPath === undefined ? undefined : relative(root, appConfigPath);

  const workspace = readWorkspaceIds();
  const live = diagnoseLive();
  const facts = Promise.allSettled([
    readExtensionPoints(),
    readLibraries(root),
    parseAppConfig(root).then(summarizeAppConfig),
    appConfigFile === undefined
      ? undefined
      : readAppConfigFormat(root, appConfigFile),
    live.then(readCams),
    live.then(readLatestUpgradeRunId),
  ]);

  const [local, { checks }, packageManager] = await Promise.all([
    localChecks(root),
    live,
    detectPackageManager(root),
  ]);

  const [
    extensionPoints,
    libraries,
    appConfig,
    format,
    cams,
    latestUpgradeRun,
  ] = await facts;
  const plugins: Record<string, string> = {};

  for (const name of COMMERCE_PLUGINS) {
    const plugin = config.plugins.get(name);

    if (plugin) {
      plugins[name] = plugin.version;
    }
  }

  return {
    appBuilder: { extensionPoints, workspace },
    appConfig,
    cams,
    doctor: summarizeChecks([...local, ...checks]),
    latestUpgradeRun,
    project: { appConfigFile, format, root },
    versions: {
      aio: readAioInfo(config),
      libraries,
      node: process.versions.node,
      packageManager,
      plugins,
    },
  };
}

/** What `aio commerce app info` collects. */
export type AppInfo = Awaited<ReturnType<typeof collectInfo>>;
