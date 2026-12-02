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
import { styleText } from "node:util";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { loadAppActions } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import {
  detectPackageManager,
  getInstalledPackageVersion,
} from "@aio-commerce-sdk/scripting-utils/project";
import { isPlainObject } from "es-toolkit";

import { readWorkspace } from "#aio/config";
import { toCommandError } from "#base/command";
import { liveChecks, localChecks } from "#checks";
import { historyRunId } from "#lifecycle/run";
import { formatMessage, formatTree, value, wrapText } from "#output/style";
import { appConfigFormat, parseAppConfig } from "#project/app-config-file";
import { APP_CONFIG_PATH, invalidFile } from "#project/files";
import { readProjectPackageJson } from "#project/package-json";
import { requireAppConfigFile } from "#project/root";

import type { Config } from "@oclif/core";
import type { Check, LiveDiagnosis } from "#checks";
import type { PackageJson } from "#project/package-json";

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

/**
 * The extension points, packages and action names of the App Builder app, and whether each action
 * is a web action, as `aio app info` reads them.
 *
 * @throws A {@link CommandError} If the App Builder config is invalid.
 */
async function readExtensionPoints() {
  try {
    // aio's loader reads the app of the working directory, which is the project root.
    return await loadAppActions();
  } catch (error) {
    throw invalidFile(APP_CONFIG_PATH, stringifyError(error), error);
  }
}

/** A fact that could not be read. Its `--json` is the error in the shape of the CLI conventions. */
class Unreadable {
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

function unknownLine({ error }: Unreadable) {
  return `Unknown: ${error.message}`;
}

/** A list under its label, or `<label>: none` without items, as the report shows other empty facts. */
function labeledTree(label: string, items: string[]) {
  return items.length > 0
    ? [`${label}:`, formatTree(items)]
    : [`${label}: none`];
}

/**
 * What `info` shows of CAMS, from what the live checks read: the association of the workspace,
 * the app's status and the ids of its latest runs. The upgrade run, which takes a request of its
 * own, is {@link Unreadable} when it can't be read.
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
      install: historyRunId(extension, "install"),
      uninstall: historyRunId(extension, "uninstall"),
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
 * What `info` collects about the plugins, the system, the project and its app. A fact that can't
 * be read is {@link Unreadable}.
 */
async function readFacts(root: string, config: Config) {
  const appConfigFile = relative(root, await requireAppConfigFile(root));
  const pkg = readProjectPackageJson(root);
  const live = liveChecks();
  const facts = Promise.all([
    readFact(readExtensionPoints),
    readFact(async () => await readLibraries(root, await pkg)),
    readFact(async () => summarizeAppConfig(await parseAppConfig(root))),
    readFact(async () => appConfigFormat(appConfigFile, await pkg)),
    readFact(async () => await readCams(await live)),
    readFact(() => {
      const { orgId, projectId, workspaceId } = readWorkspace();
      return { orgId, projectId, workspaceId };
    }),
  ]);

  const [local, { checks }, packageManager] = await Promise.all([
    localChecks(root),
    live,
    detectPackageManager(root),
  ]);

  const [extensionPoints, libraries, appConfig, format, cams, workspace] =
    await facts;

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

type Facts = Awaited<ReturnType<typeof readFacts>>;

function versionLines({ versions }: Facts) {
  const { aio, libraries, node, packageManager, plugins } = versions;
  return [
    ...Object.entries(plugins).map(
      ([name, version]) => `${name} ${value(version)}`,
    ),
    `Node ${value(node)}`,
    `Package manager: ${packageManager}`,
    `aio ${aio.version ? value(aio.version) : "(version unknown)"} on ${aio.os}`,
    ...labeledTree(
      "aio plugins",
      aio.plugins.map(
        ({ name, type, version }) => `${name} ${value(version)} (${type})`,
      ),
    ),
    ...(libraries instanceof Unreadable
      ? ["Libraries:", unknownLine(libraries)]
      : labeledTree(
          "Libraries",
          Object.entries(libraries).map(
            ([name, version]) => `${name} ${value(version)}`,
          ),
        )),
  ];
}

function projectLines({ appConfig, project }: Facts) {
  const format =
    project.format instanceof Unreadable ? "" : ` (${project.format})`;

  return [
    `Root: ${project.root}`,
    `Config: ${project.appConfigFile}${format}`,
    ...(appConfig instanceof Unreadable
      ? [unknownLine(appConfig)]
      : [
          `Domains: ${appConfig.domains.join(", ") || "none"}`,
          ...Object.entries(appConfig.counts).map(
            ([path, count]) => `${path}: ${count}`,
          ),
        ]),
  ];
}

function appBuilderLines({ appBuilder }: Facts) {
  const { extensionPoints, workspace } = appBuilder;
  return [
    workspace instanceof Unreadable
      ? unknownLine(workspace)
      : `Org ${value(workspace.orgId)}, project ${value(workspace.projectId)}, workspace ${value(workspace.workspaceId)}`,
    ...(extensionPoints instanceof Unreadable
      ? [unknownLine(extensionPoints)]
      : extensionPoints.flatMap(({ id, packages }) =>
          labeledTree(
            id,
            packages.flatMap(({ actions, name }) =>
              actions.map(
                ({ name: action, web }) =>
                  `${name}/${action}${web ? " (web action)" : ""}`,
              ),
            ),
          ),
        )),
  ];
}

function camsLines({ cams }: Facts) {
  if (cams instanceof Unreadable) {
    return [unknownLine(cams)];
  }

  if (!cams.associated) {
    return ["The workspace is not associated with a Commerce instance."];
  }

  const { extensionId, instance, latestRuns, status, version } = cams;
  const runs: string[] = [];

  if (latestRuns.install) {
    runs.push(`install ${value(latestRuns.install)}`);
  }

  if (latestRuns.uninstall) {
    runs.push(`uninstall ${value(latestRuns.uninstall)}`);
  }

  if (latestRuns.upgrade instanceof Unreadable) {
    runs.push(`upgrade unknown (${latestRuns.upgrade.error.message})`);
  } else if (latestRuns.upgrade) {
    runs.push(`upgrade ${value(latestRuns.upgrade)}`);
  }

  return [
    `Extension ${value(extensionId)}, associated with ${instance.baseUrl} (${instance.env})`,
    `Status ${status ?? "unknown"}${version ? `, version ${value(version)}` : ""}`,
    `Latest runs: ${runs.join(", ") || "none"}`,
  ];
}

function doctorLines({ doctor: { counts, problems } }: Facts) {
  return [
    `${counts.pass} passed, ${counts.warn} warned, ${counts.fail} failed, ${counts.skip} skipped. Run \`aio commerce app doctor\` for details.`,
    ...(problems.length > 0
      ? [
          formatTree(
            problems.map(
              ({ message, name, status }) =>
                `${name} (${status}): ${message.split("\n")[0]}`,
            ),
          ),
        ]
      : []),
  ];
}

/**
 * Reads what `aio commerce app info` shows about the plugins, the system, the project and its app.
 * A fact that can't be read becomes its error: in the conventions' shape in `json`, and an
 * "Unknown: ..." line in `sections`.
 *
 * @param root - The project root.
 * @param config - The configuration of the running CLI, with its plugins.
 * @returns The `--json` document, and the same facts as titled sections of lines for people.
 * @throws If the package manager can't be detected.
 */
export async function collectInfo(root: string, config: Config) {
  const facts = await readFacts(root, config);
  return {
    json: facts,
    sections: [
      { lines: versionLines(facts), title: "Versions" },
      { lines: projectLines(facts), title: "Project" },
      { lines: appBuilderLines(facts), title: "App Builder" },
      { lines: camsLines(facts), title: "Commerce App Management" },
      { lines: doctorLines(facts), title: "Doctor" },
    ],
  };
}

/** The report for people on a live terminal: a section per kind of fact, wrapped to fit in a box `columns` wide. */
export function formatReport(
  sections: { lines: string[]; title: string }[],
  columns: number,
) {
  const report = sections
    .map(({ lines, title }) => [styleText("bold", title), ...lines].join("\n"))
    .join("\n\n");

  // The 9 columns of clack's box that are not text: the guide line and a space, a border and two
  // spaces on each side, and one column clack may drop to keep the width even.
  return wrapText(formatMessage(report), columns - 9);
}
