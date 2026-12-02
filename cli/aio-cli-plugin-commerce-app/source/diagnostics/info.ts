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
import { extname, join } from "node:path";

import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { isPlainObject } from "es-toolkit";
import * as v from "valibot";

import { readWorkspace } from "#aio/config";
import { runAioProcess } from "#aio/process";
import { toCommandError } from "#base/command";
import { CommandError, errorCode } from "#base/error";
import { newestRunIdInHistory } from "#cams/lifecycle";
import { localChecks } from "#diagnostics/checks";
import { diagnoseLive } from "#diagnostics/live-checks";
import { readAppConfigWithAnyLibApp } from "#project/lib-app";
import {
  detectPackageManager,
  findInstalledVersion,
} from "#project/package-manager";
import { findAppConfigFile } from "#project/root";

import type { Check, CheckStatus } from "#diagnostics/checks";
import type { LiveDiagnosis } from "#diagnostics/live-checks";

/** A fact that could not be read, and why, in the error shape of the CLI conventions. */
export type Unknown = { error: { code: string; message: string } };

/** A fact, or why it could not be read. */
export type Fact<T> = T | Unknown;

const LIBRARY_PREFIX = "aio-commerce-";
const ADOBE_SCOPE = "@adobe";

/** Whether a fact could not be read. */
export function isUnknown(fact: unknown): fact is Unknown {
  return typeof fact === "object" && fact !== null && "error" in fact;
}

function unknown(error: unknown) {
  const { code, message } = toCommandError(error);

  return { error: { code, message } } satisfies Unknown;
}

async function readFact<T>(read: () => Promise<T> | T) {
  try {
    return await read();
  } catch (error) {
    return unknown(error);
  }
}

/**
 * Runs an `aio` command with `--json` and parses what it prints with `schema`.
 * @throws A {@link CommandError} If the command fails or prints no JSON.
 * @throws A `CommerceSdkValidationError` If the JSON doesn't match `schema`.
 */
async function runAioJson<const TSchema extends v.GenericSchema>(
  args: string[],
  root: string,
  schema: TSchema,
) {
  const command = `aio ${[...args, "--json"].join(" ")}`;
  let stdout: string;

  try {
    stdout = await runAioProcess([...args, "--json"], root);
  } catch (error) {
    const code = errorCode(error);

    throw new CommandError(
      {
        code: "aio-command-failed",
        message: `\`${command}\` failed${code === undefined ? "" : ` (${String(code)})`}.`,
      },
      { cause: error },
    );
  }

  let json: unknown;

  try {
    json = JSON.parse(stdout);
  } catch (error) {
    throw new CommandError(
      {
        code: "aio-command-failed",
        message: `\`${command}\` did not print JSON.`,
      },
      { cause: error },
    );
  }

  return parseOrThrow(
    schema,
    json,
    `\`${command}\` printed JSON this plugin can't read.`,
  );
}

const AioInfoSchema = v.looseObject({
  "CLI Plugins": v.optional(
    v.record(
      v.string(),
      v.array(
        v.looseObject({
          name: v.string(),
          type: v.optional(v.string()),
          version: v.string(),
        }),
      ),
    ),
  ),
  System: v.optional(v.looseObject({ OS: v.optional(v.string()) })),
});

/** The OS, the aio version and its plugins, from `aio info`. */
async function readAioInfo(root: string) {
  const info = await runAioJson(["info"], root, AioInfoSchema);

  const plugins = Object.values(info["CLI Plugins"] ?? {})
    .flat()
    .map(({ name, type, version }) => ({ name, type, version }));

  return {
    os: info.System?.OS,
    plugins,
    version: plugins.find(({ name }) => name === "@adobe/aio-cli")?.version,
  };
}

/** Every `@adobe/aio-commerce-*` package that the project declares or has in `node_modules`, with the version it resolves. */
async function readLibraries(root: string) {
  const pkg = JSON.parse(
    await readFile(join(root, "package.json"), "utf-8").catch(() => "{}"),
  ) as { dependencies?: object; devDependencies?: object };

  const declared = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

  const installed = await readdir(join(root, "node_modules", ADOBE_SCOPE))
    .then((folders) => folders.map((folder) => `${ADOBE_SCOPE}/${folder}`))
    .catch(() => []);

  const names = [...new Set([...declared, ...installed])]
    .filter((name) => name.startsWith(`${ADOBE_SCOPE}/${LIBRARY_PREFIX}`))
    .toSorted();

  const versions = await Promise.all(
    names.map(async (name) => await findInstalledVersion(root, name)),
  );

  return Object.fromEntries(
    names.flatMap((name, index) =>
      versions[index] ? [[name, versions[index]] as const] : [],
    ),
  );
}

/** The format of an app config file, as `init --format` names it. */
async function configFormat(root: string, file: string) {
  const extension = extname(file);

  if ([".ts", ".mts", ".cts"].includes(extension)) {
    return "ts";
  }

  if (extension !== ".js") {
    return extension === ".mjs" ? "esm" : "cjs";
  }

  const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf-8"));

  return pkg.type === "module" ? "esm" : "cjs";
}

async function readProject(root: string) {
  const file = findAppConfigFile(root);

  return {
    appConfigFile: file,
    format: file
      ? await readFact(async () => await configFormat(root, file))
      : file,
    root,
  };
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

/** The values of an action's `web` field that make it a web action. */
const WEB_ACTION_VALUES = new Set<unknown>([true, "yes", "raw"]);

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

/** The extension points, packages and action names of the App Builder app, from `aio app info`, and whether each action is a web action. */
async function readExtensionPoints(root: string) {
  const { all } = await runAioJson(
    ["app", "info"],
    root,
    AppBuilderConfigSchema,
  );

  return Object.entries(all).map(([id, extension]) => ({
    id,
    packages: Object.entries(extension.manifest?.full?.packages ?? {}).map(
      ([name, pkg]) => ({
        actions: Object.entries(pkg.actions ?? {}).map(([action, config]) => ({
          name: action,
          web: WEB_ACTION_VALUES.has(config.web),
        })),
        name,
      }),
    ),
  }));
}

/** The org, project and workspace ids of the App Builder workspace. */
function readWorkspaceIds() {
  const { orgId, projectId, workspaceId } = readWorkspace();

  return { orgId, projectId, workspaceId };
}

/** The association of the workspace, the app's status and the ids of its latest runs, from what the live checks read. */
async function readCams({ association, error, extension }: LiveDiagnosis) {
  if (association === null) {
    return { associated: false as const };
  }

  if (!(association && extension)) {
    return unknown(error);
  }

  const { client, extensionId, instance } = association;

  const upgrade = await readFact(
    async () => await client.getLatestUpgradeRun({ extensionId }),
  );

  return {
    associated: true as const,
    extensionId,
    instance,
    latestRuns: {
      install: newestRunIdInHistory(extension, "install"),
      uninstall: newestRunIdInHistory(extension, "uninstall"),
      upgrade: isUnknown(upgrade) ? upgrade : upgrade?.id,
    },
    status: extension.currentStatus,
    version: extension.currentVersion,
  };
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
    problems: checks.flatMap(({ message, name, status }) =>
      status === "fail" || status === "warn" ? [{ message, name, status }] : [],
    ),
  };
}

/** A step of the collection: what `info` shows while it runs and once it ended. */
export type InfoStep = { done: string; running: string };

/** Runs a step of the collection, which `info` replaces with one that shows the step's progress. */
export type StepRunner = <T>(
  step: InfoStep,
  read: () => Promise<T>,
) => Promise<T>;

/**
 * What `aio commerce app info` collects about the plugins, the system, the project and its app.
 * Each fact comes from a field it names, so nothing else of what it reads, such as action inputs, reaches the output.
 *
 * @param plugins - The versions of the `aio commerce` plugins that are installed, by name.
 */
export async function collectInfo(
  root: string,
  plugins: Record<string, string>,
  runStep: StepRunner = async (_step, read) => await read(),
) {
  const readStep = async <T>(step: InfoStep, read: () => Promise<T>) =>
    await readFact(async () => await runStep(step, read));

  const reads = [
    readStep(
      { done: "Ran `aio info`", running: "Running `aio info`" },
      async () => await readAioInfo(root),
    ),
    readStep(
      { done: "Ran `aio app info`", running: "Running `aio app info`" },
      async () => await readExtensionPoints(root),
    ),
    readStep(
      {
        done: "Read the installed libraries",
        running: "Reading the installed libraries",
      },
      async () => await readLibraries(root),
    ),
    readStep(
      { done: "Read the app config", running: "Reading the app config" },
      async () => summarizeAppConfig(await readAppConfigWithAnyLibApp(root)),
    ),
    runStep(
      { done: "Ran the local checks", running: "Running the local checks" },
      async () => await localChecks(root),
    ),
    runStep(
      { done: "Ran the live checks", running: "Running the live checks" },
      async () => {
        const live = await diagnoseLive(undefined);

        return { cams: await readCams(live), live };
      },
    ),
    detectPackageManager(root),
    readProject(root),
  ] as const;

  // Every step ends before the collection does, so a step that throws leaves no other step's progress running.
  await Promise.allSettled(reads);

  const [
    aio,
    extensionPoints,
    libraries,
    appConfig,
    local,
    { cams, live },
    packageManager,
    project,
  ] = await Promise.all(reads);

  return {
    appBuilder: {
      extensionPoints,
      workspace: await readFact(readWorkspaceIds),
    },
    appConfig,
    cams,
    doctor: summarizeChecks([...local, ...live.checks]),
    project,
    versions: {
      aio,
      libraries,
      node: process.versions.node,
      packageManager: packageManager.name,
      plugins,
    },
  };
}

export type AppInfo = Awaited<ReturnType<typeof collectInfo>>;
