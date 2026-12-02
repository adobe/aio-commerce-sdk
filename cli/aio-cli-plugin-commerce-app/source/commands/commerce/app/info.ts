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

import { styleText } from "node:util";

import { box, spinner } from "@clack/prompts";

import { BaseCommand, toCommandError } from "#base/command";
import { collectInfo } from "#diagnostics/info";
import { isLiveTerminal } from "#output/streams";
import { formatMessage, formatTree, value, wrapText } from "#output/style";

import type { AppInfo, InfoStep } from "#diagnostics/info";
import type { Output } from "#output/streams";

/** The plugins whose versions `info` reports. */
const PLUGINS = [
  "@adobe/aio-cli-plugin-commerce",
  "@adobe/aio-cli-plugin-commerce-app",
];

/** A fact that could not be read, in the error shape of the CLI conventions. */
function errorJson(reason: unknown) {
  const { code, message } = toCommandError(reason);

  return { error: { code, message } };
}

function settledValue<T>(result: PromiseSettledResult<T>) {
  return result.status === "fulfilled"
    ? result.value
    : errorJson(result.reason);
}

function camsJson(cams: AppInfo["cams"]) {
  if (cams.status === "rejected") {
    return errorJson(cams.reason);
  }

  if (!cams.value.associated) {
    return cams.value;
  }

  const { latestRuns } = cams.value;

  return {
    ...cams.value,
    latestRuns: { ...latestRuns, upgrade: settledValue(latestRuns.upgrade) },
  };
}

/** The JSON document of `--json`: each fact, or the error that kept it from being read. */
function infoJson({
  appBuilder,
  appConfig,
  cams,
  doctor,
  project,
  versions,
}: AppInfo) {
  return {
    appBuilder: {
      extensionPoints: settledValue(appBuilder.extensionPoints),
      workspace: settledValue(appBuilder.workspace),
    },
    appConfig: settledValue(appConfig),
    cams: camsJson(cams),
    doctor,
    project: { ...project, format: settledValue(project.format) },
    versions: {
      ...versions,
      aio: settledValue(versions.aio),
      libraries: settledValue(versions.libraries),
    },
  };
}

function unknownLine(reason: unknown) {
  return `Unknown: ${toCommandError(reason).message}`;
}

/** A list under its label, or `<label>: none` without items, as the report shows other empty facts. */
function labeledTree(label: string, items: string[]) {
  return items.length > 0
    ? [`${label}:`, formatTree(items)]
    : [`${label}: none`];
}

function versionLines({ versions }: AppInfo) {
  const { aio, libraries, node, packageManager, plugins } = versions;

  return [
    ...Object.entries(plugins).map(
      ([name, version]) => `${name} ${value(version)}`,
    ),
    `Node ${value(node)}`,
    `Package manager: ${packageManager}`,
    ...(aio.status === "fulfilled"
      ? [
          `aio ${aio.value.version ? value(aio.value.version) : "(version unknown)"} on ${aio.value.os ?? "an unknown OS"}`,
          ...labeledTree(
            "aio plugins",
            aio.value.plugins.map(
              ({ name, type, version }) =>
                `${name} ${value(version)}${type ? ` (${type})` : ""}`,
            ),
          ),
        ]
      : [unknownLine(aio.reason)]),
    ...(libraries.status === "fulfilled"
      ? labeledTree(
          "Libraries",
          Object.entries(libraries.value).map(
            ([name, version]) => `${name} ${value(version)}`,
          ),
        )
      : ["Libraries:", unknownLine(libraries.reason)]),
  ];
}

function projectLines({ appConfig, project }: AppInfo) {
  const format =
    project.format.status === "fulfilled" && project.format.value
      ? ` (${project.format.value})`
      : "";

  return [
    `Root: ${project.root}`,
    `Config: ${project.appConfigFile ?? "none"}${format}`,
    ...(appConfig.status === "fulfilled"
      ? [
          `Domains: ${appConfig.value.domains.join(", ") || "none"}`,
          ...Object.entries(appConfig.value.counts).map(
            ([path, count]) => `${path}: ${count}`,
          ),
        ]
      : [unknownLine(appConfig.reason)]),
  ];
}

function appBuilderLines({ appBuilder }: AppInfo) {
  const { extensionPoints, workspace } = appBuilder;

  return [
    workspace.status === "fulfilled"
      ? `Org ${value(workspace.value.orgId)}, project ${value(workspace.value.projectId)}, workspace ${value(workspace.value.workspaceId)}`
      : unknownLine(workspace.reason),
    ...(extensionPoints.status === "rejected"
      ? [unknownLine(extensionPoints.reason)]
      : extensionPoints.value.flatMap(({ id, packages }) =>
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

function camsLines({ cams }: AppInfo) {
  if (cams.status === "rejected") {
    return [unknownLine(cams.reason)];
  }

  if (!cams.value.associated) {
    return ["The workspace is not associated with a Commerce instance."];
  }

  const { extensionId, instance, latestRuns, status, version } = cams.value;
  const { upgrade } = latestRuns;

  const runs = Object.entries({
    ...latestRuns,
    upgrade: upgrade.status === "fulfilled" ? upgrade.value : undefined,
  }).flatMap(([operation, id]) => (id ? [`${operation} ${value(id)}`] : []));

  if (upgrade.status === "rejected") {
    runs.push(`upgrade unknown (${toCommandError(upgrade.reason).message})`);
  }

  return [
    `Extension ${value(extensionId)}, associated with ${instance.baseUrl} (${instance.env})`,
    `Status ${status ?? "unknown"}${version ? `, version ${value(version)}` : ""}`,
    `Latest runs: ${runs.join(", ") || "none"}`,
  ];
}

function doctorLines({ doctor: { counts, problems } }: AppInfo) {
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

const SECTIONS = [
  ["Versions", versionLines],
  ["Project", projectLines],
  ["App Builder", appBuilderLines],
  ["Commerce App Management", camsLines],
  ["Doctor", doctorLines],
] as const;

/** Shows a line for each step of the collection that ended, in the order they end, and on a live terminal a spinner on the first step that still runs. */
function showSteps(output: Output) {
  const live = isLiveTerminal(output);
  const running: InfoStep[] = [];
  let progress: ReturnType<typeof spinner> | undefined;
  let ended = 0;

  // clack's spinner draws a guide line above itself, which only the first one keeps so the step lines have no gaps.
  const spinFirst = () => {
    const [first] = running;

    if (live && first) {
      progress = spinner({
        output: output.stdout,
        withGuide: progress === undefined,
      });
      progress.start(formatMessage(first.running));
    }
  };

  return async <T>(step: InfoStep, read: () => Promise<T>) => {
    running.push(step);

    if (running.length === 1) {
      spinFirst();
    }

    let failure: string | undefined;

    try {
      return await read();
    } catch (error) {
      failure = toCommandError(error).message;

      throw error;
    } finally {
      running.splice(running.indexOf(step), 1);

      const line = failure?.split("\n")[0];

      const { log } = output;
      const first = ended === 0;

      ended += 1;

      if (line === undefined) {
        if (live) {
          progress?.stop(formatMessage(step.done));
        } else {
          (first ? log.step : log.step.tight)(step.done);
        }
      } else if (live) {
        progress?.error(formatMessage(line));
      } else {
        (first ? log.error : log.error.tight)(line);
      }

      spinFirst();
    }
  };
}

/** The report for people on a live terminal: a section per kind of fact, wrapped to fit in a box `columns` wide. */
function formatReport(info: AppInfo, columns: number) {
  const report = SECTIONS.map(([title, describe]) =>
    [styleText("bold", title), ...describe(info)].join("\n"),
  ).join("\n\n");

  // The 9 columns of clack's box that are not text: the guide line and a space, a border and two
  // spaces on each side, and one column clack may drop to keep the width even.
  return wrapText(formatMessage(report), columns - 9);
}

export default class Info extends BaseCommand<typeof Info> {
  public static override summary =
    "Show facts about the app, its project and the CLI, for someone who helps with a problem.";

  public static override description =
    "Shows the versions of the aio commerce plugins, aio and its plugins, Node and the project's @adobe/aio-commerce-* libraries, the package manager and the OS; the project's root and app config, with its domains and how many items each list has, but no values; the App Builder org, project and workspace ids, and the extension points, packages and action names from `aio app info`, without their settings or inputs; the association with a Commerce instance, the app's status and its latest runs; and a summary of `aio commerce app doctor`. It runs `aio info` and `aio app info`, and reports what it can't read instead of failing.";

  public static override enableJsonFlag = true;

  public async run() {
    const plugins = Object.fromEntries(
      PLUGINS.flatMap((name) => {
        const plugin = this.config.plugins.get(name);

        return plugin ? [[name, plugin.version] as const] : [];
      }),
    );

    const { log, stdout } = this.output;

    const info = await collectInfo(
      this.projectRoot,
      plugins,
      this.jsonEnabled() ? undefined : showSteps(this.output),
    );

    if (!this.jsonEnabled()) {
      if (isLiveTerminal(this.output)) {
        box(formatReport(info, stdout.columns ?? 80), "", {
          output: stdout,
          rounded: true,
          width: "auto",
        });
      } else {
        for (const [title, describe] of SECTIONS) {
          log.step(title);

          log.message(describe(info).join("\n"));
        }
      }

      if (info.project.appConfigFile) {
        log.info(
          `When you contact support, attach ${info.project.appConfigFile} along with this output.`,
        );
      }
    }

    return infoJson(info);
  }
}
