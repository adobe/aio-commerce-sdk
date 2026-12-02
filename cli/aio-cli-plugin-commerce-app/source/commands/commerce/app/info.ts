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
import { collectInfo, isUnknown } from "#diagnostics/info";
import { log } from "#output/log";
import { isLiveTerminal } from "#output/prompts";
import { formatList, formatMessage, value, wrapText } from "#output/style";

import type { AppInfo, Fact, InfoStep } from "#diagnostics/info";

/** The plugins whose versions `info` reports. */
const PLUGINS = [
  "@adobe/aio-cli-plugin-commerce",
  "@adobe/aio-cli-plugin-commerce-app",
];

function lines<T>(fact: Fact<T>, describe: (value: T) => string[]) {
  return isUnknown(fact) ? [`Unknown: ${fact.error.message}`] : describe(fact);
}

function versionLines({ versions }: AppInfo) {
  const { aio, libraries, node, packageManager, plugins } = versions;

  return [
    ...Object.entries(plugins).map(
      ([name, version]) => `${name} ${value(version)}`,
    ),
    `Node ${value(node)}`,
    `Package manager: ${packageManager}`,
    ...lines(aio, ({ os, plugins: aioPlugins, version }) => [
      `aio ${version ? value(version) : "(version unknown)"} on ${os ?? "an unknown OS"}`,
      "aio plugins:",
      formatList(
        aioPlugins.map(
          ({ name, type, version: pluginVersion }) =>
            `${name} ${value(pluginVersion)}${type ? ` (${type})` : ""}`,
        ),
      ),
    ]),
    "Libraries:",
    ...lines(libraries, (installed) => [
      formatList(
        Object.entries(installed).map(
          ([name, version]) => `${name} ${value(version)}`,
        ),
      ),
    ]),
  ];
}

function projectLines({ appConfig, project }: AppInfo) {
  const format =
    project.format === undefined || isUnknown(project.format)
      ? ""
      : ` (${project.format})`;

  return [
    `Root: ${project.root}`,
    `Config: ${project.appConfigFile ?? "none"}${format}`,
    ...lines(appConfig, ({ counts, domains }) => [
      `Domains: ${domains.join(", ") || "none"}`,
      ...Object.entries(counts).map(([path, count]) => `${path}: ${count}`),
    ]),
  ];
}

function appBuilderLines({ appBuilder }: AppInfo) {
  return [
    ...lines(appBuilder.workspace, ({ orgId, projectId, workspaceId }) => [
      `Org ${value(orgId)}, project ${value(projectId)}, workspace ${value(workspaceId)}`,
    ]),
    ...lines(appBuilder.extensionPoints, (extensionPoints) =>
      extensionPoints.flatMap(({ id, packages }) => [
        id,
        formatList(
          packages.flatMap(({ actions, name }) =>
            actions.map(
              ({ name: action, web }) =>
                `${name}/${action}${web ? " (web action)" : ""}`,
            ),
          ),
        ),
      ]),
    ),
  ];
}

function camsLines({ cams }: AppInfo) {
  return lines(cams, (association) => {
    if (!association.associated) {
      return ["The workspace is not associated with a Commerce instance."];
    }

    const { extensionId, instance, latestRuns, status, version } = association;

    const runs = Object.entries(latestRuns).flatMap(([operation, id]) => {
      if (isUnknown(id)) {
        return [`${operation} unknown (${id.error.message})`];
      }

      return id ? [`${operation} ${value(id)}`] : [];
    });

    return [
      `Extension ${value(extensionId)}, associated with ${instance.baseUrl} (${instance.env})`,
      `Status ${status ?? "unknown"}${version ? `, version ${value(version)}` : ""}`,
      `Latest runs: ${runs.join(", ") || "none"}`,
    ];
  });
}

function doctorLines({ doctor: { counts, problems } }: AppInfo) {
  return [
    `${counts.pass} passed, ${counts.warn} warned, ${counts.fail} failed, ${counts.skip} skipped. Run \`aio commerce app doctor\` for details.`,
    ...(problems.length > 0
      ? [
          formatList(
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
function showSteps(live: boolean) {
  const running: InfoStep[] = [];
  let progress: ReturnType<typeof spinner> | undefined;
  let ended = 0;

  // clack's spinner draws a guide line above itself, which only the first one keeps so the step lines have no gaps.
  const spinFirst = () => {
    const [first] = running;

    if (live && first) {
      progress = spinner({ withGuide: progress === undefined });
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

      const spacing = ended === 0 ? undefined : 0;

      ended += 1;

      if (line === undefined) {
        if (live) {
          progress?.stop(formatMessage(step.done));
        } else {
          log.step(step.done, { spacing });
        }
      } else if (live) {
        progress?.error(formatMessage(line));
      } else {
        log.error(line, { spacing });
      }

      spinFirst();
    }
  };
}

/** The report for people on a live terminal: a section per kind of fact, wrapped to fit in a box. */
function formatReport(info: AppInfo) {
  const report = SECTIONS.map(([title, describe]) =>
    [styleText("bold", title), ...describe(info)].join("\n"),
  ).join("\n\n");

  // The 9 columns of clack's box that are not text: the guide line and a space, a border and two
  // spaces on each side, and one column clack may drop to keep the width even.
  return wrapText(formatMessage(report), process.stdout.columns - 9);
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

    const live = isLiveTerminal();

    const info = await collectInfo(
      this.projectRoot,
      plugins,
      this.jsonEnabled() ? undefined : showSteps(live),
    );

    if (!this.jsonEnabled()) {
      if (live) {
        box(formatReport(info), "", { rounded: true, width: "auto" });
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

    return info;
  }
}
