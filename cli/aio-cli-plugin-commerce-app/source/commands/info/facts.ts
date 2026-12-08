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
import { extname, join, relative } from "node:path";

import {
  findInstalledPackage,
  getPackageManager,
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";
import { isPlainObject } from "es-toolkit";

import { readAppActions } from "#lib/aio/app-config";
import { readWorkspace } from "#lib/aio/config";
import { runLiveChecks } from "#lib/checks/live";
import { runLocalChecks } from "#lib/checks/local";
import { toCommandError } from "#lib/command";
import { findHistoryRunId } from "#lib/lifecycle/run";
import { parseAppConfig, requireAppConfigFile } from "#lib/project";

import type { CommandError, Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { CommerceAppConfig } from "@adobe/aio-commerce-lib-app/config";
import type { Config } from "@oclif/core";
import type { AsyncReturnType, PackageJson } from "type-fest";
import type { ResolvedInstance } from "#lib/aio/instance";
import type { Check } from "#lib/checks/common";
import type { LiveDiagnosis } from "#lib/checks/live";

/** The name prefix of the SDK libraries whose versions `info` reports. */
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

/**
 * The format of an app config file, from its extension. A `.js` file has the module type of its
 * package.
 */
function appConfigFormat(path: string, pkg: PackageJson | undefined) {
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

/**
 * Every `@adobe/aio-commerce-*` package that the project declares or has in `node_modules`, with
 * the version it resolves.
 */
async function readLibraries(root: string, pkg: PackageJson | undefined) {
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
        [name, findInstalledPackage(root, name)?.version] as const,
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
 * Adds to `counts` how many items each list of objects in `data` has, by path. Lists of plain
 * values, such as `env: ["paas"]`, are values and are not counted.
 */
function countItems(
  data: unknown,
  path: string,
  counts: Record<string, number>,
) {
  if (Array.isArray(data)) {
    const items = data.filter(isPlainObject);

    if (items.length > 0) {
      counts[path] = (counts[path] ?? 0) + items.length;
    }

    for (const item of items) {
      countItems(item, `${path}[]`, counts);
    }

    return;
  }

  if (isPlainObject(data)) {
    for (const [key, child] of Object.entries(data)) {
      countItems(child, path ? `${path}.${key}` : key, counts);
    }
  }
}

/**
 * The app's id, name and version, the domains the app config has and how many items each of its
 * lists has, without any other value.
 */
function summarizeAppConfig(config: CommerceAppConfig) {
  const domains = Object.keys(config)
    .filter((key) => key !== "metadata" && config[key] !== undefined)
    .toSorted();

  const counts: Record<string, number> = {};

  for (const domain of domains) {
    countItems(config[domain], domain, counts);
  }

  const { displayName, id, version } = config.metadata;
  return { counts, domains, metadata: { displayName, id, version } };
}

/**
 * The extension points, packages and action names of the App Builder app, and whether each action
 * is a web action, as `app.config.yaml` declares them.
 *
 * @throws A {@link CommandError} If the App Builder config is invalid.
 */
async function readExtensionPoints(root: string) {
  const byExtension = Object.groupBy(
    await readAppActions(root),
    (action) => action.extension,
  );

  return Object.entries(byExtension).map(([id, actions = []]) => ({
    id,
    packages: Object.entries(
      Object.groupBy(actions, (action) => action.package),
    ).map(([name, packageActions = []]) => ({
      actions: packageActions.map((action) => ({
        name: action.name,
        web: action.web,
      })),
      name,
    })),
  }));
}

/** A fact that could not be read. Its `--json` is the error in the shape of the CLI conventions. */
export class Unreadable {
  /** The error that kept the fact from being read, as `code` and `message`. */
  public readonly error: { code: string; message: string };

  public constructor(reason: unknown) {
    const { code, message } = toCommandError(reason);
    this.error = { code, message };
  }
}

/** A fact, or what kept it from being read. */
async function readFact<T>(read: () => Promise<T> | T) {
  try {
    return await read();
  } catch (error) {
    return new Unreadable(error);
  }
}

/**
 * What `info` shows of CAMS, from what the live checks read: the association of the workspace,
 * the app's status and the ids of its latest runs. It is {@link Unreadable} when the live checks
 * couldn't read the association or its extension. The upgrade run takes a request of its own, so it
 * is {@link Unreadable} on its own when that request fails.
 */
async function readCams({ cams }: LiveDiagnosis) {
  if (cams.kind === "not-associated") {
    return { associated: false as const };
  }

  if (cams.kind === "unreadable") {
    return new Unreadable(cams.error);
  }

  const { association, extension } = cams;
  return {
    associated: true as const,
    extensionId: association.extensionId,
    instance: association.instance,
    latestRuns: {
      install: findHistoryRunId(extension, "install"),
      uninstall: findHistoryRunId(extension, "uninstall"),
      upgrade: await readFact(async () => {
        const run = await association.client.getLatestUpgradeRun({
          extensionId: association.extensionId,
        });

        return run?.id;
      }),
    },
    status: extension.currentStatus,
    version: extension.currentVersion,
  };
}

/** How many checks ended with each status, and the ones that did not pass. */
function summarizeChecks(checks: Check[]) {
  const counts: Record<Check["status"], number> = {
    failed: 0,
    passed: 0,
    skipped: 0,
    warning: 0,
  };

  for (const { status } of checks) {
    counts[status] += 1;
  }

  return {
    counts,
    problems: checks
      .filter(({ status }) => status === "failed" || status === "warning")
      .map(({ message, name, status }) => ({ message, name, status })),
  };
}

/**
 * Reads what `info` collects about the plugins, the system, the project and its app. A fact that
 * can't be read is {@link Unreadable}.
 *
 * @param root - The project root.
 * @param config - The configuration of the running CLI, with its plugins.
 * @param getToken - Reads the user's access token, for the live checks.
 * @param readSaved - Reads the instance the project's `.aio` or the saved default selects, for
 * the live checks.
 * @param diagnostics - The command's diagnostics, which log each request of the live checks.
 */
export async function readFacts(
  root: string,
  config: Config,
  getToken: () => Promise<string>,
  readSaved: () => Promise<ResolvedInstance | null>,
  diagnostics: Diagnostics,
) {
  const pkg = new ProjectDraft(root).readPackageJson();
  const file = requireAppConfigFile(root);
  const appConfigFile = readFact(async () => relative(root, await file));
  const format = readFact(async () => appConfigFormat(await file, await pkg));
  const live = runLiveChecks(getToken, readSaved, diagnostics);
  const extensionPoints = readFact(async () => await readExtensionPoints(root));
  const libraries = readFact(async () => await readLibraries(root, await pkg));
  const appConfig = readFact(async () =>
    summarizeAppConfig(await parseAppConfig(root)),
  );
  const cams = live.then(readCams);
  const workspace = readFact(() => {
    const { orgId, projectId, workspaceId } = readWorkspace();
    return { orgId, projectId, workspaceId };
  });
  const local = runLocalChecks(root);
  const packageManager = readFact(
    async () => (await getPackageManager(root)).name,
  );

  const plugins: Record<string, string> = {};

  for (const name of COMMERCE_PLUGINS) {
    const plugin = config.plugins.get(name);

    if (plugin) {
      plugins[name] = plugin.version;
    }
  }

  const { checks } = await live;
  return {
    appBuilder: {
      extensionPoints: await extensionPoints,
      workspace: await workspace,
    },
    appConfig: await appConfig,
    cams: await cams,
    doctor: summarizeChecks([...(await local), ...checks]),
    project: { appConfigFile: await appConfigFile, format: await format, root },
    versions: {
      aio: readAioInfo(config),
      libraries: await libraries,
      node: process.versions.node,
      packageManager: await packageManager,
      plugins,
    },
  };
}

/** Everything `info` reports, as {@link readFacts} collects it. */
export type Facts = AsyncReturnType<typeof readFacts>;
