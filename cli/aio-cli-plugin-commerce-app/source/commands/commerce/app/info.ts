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

import { spinner } from "@clack/prompts";

import { BaseCommand } from "#base/command";
import { hasText } from "#base/text";
import { collectInfo, isUnknown } from "#diagnostics/info";
import { log } from "#output/log";
import { formatList, value } from "#output/style";

import type { AppInfo, Fact } from "#diagnostics/info";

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
            `${name} ${value(pluginVersion)}${hasText(type) ? ` (${type})` : ""}`,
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

      return hasText(id) ? [`${operation} ${value(id)}`] : [];
    });

    return [
      `Extension ${value(extensionId)}, associated with ${instance.baseUrl} (${instance.env})`,
      `Status ${status ?? "unknown"}${hasText(version) ? `, version ${value(version)}` : ""}`,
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

export default class Info extends BaseCommand<typeof Info> {
  public static override summary =
    "Show facts about the app, its project and the CLI, for someone who helps with a problem.";

  public static override description =
    "Shows the versions of the aio commerce plugins, aio and its plugins, Node and the project's @adobe/aio-commerce-* libraries, the package manager and the OS; the project's root and app config, with its domains and how many items each list has, but no values; the App Builder org, project and workspace ids, and the extension points, packages and action names from `aio app info`, without their settings or inputs; the association with a Commerce instance, the app's status and its latest runs; and a summary of `aio commerce app doctor`. It runs `aio info` and `aio app info`, and reports what it can't read instead of failing.";

  public static override enableJsonFlag = true;

  public async run() {
    const progress = this.jsonEnabled() ? undefined : spinner();

    progress?.start("Collecting information...");

    const plugins = Object.fromEntries(
      PLUGINS.flatMap((name) => {
        const plugin = this.config.plugins.get(name);

        return plugin ? [[name, plugin.version] as const] : [];
      }),
    );

    const info = await collectInfo(this.projectRoot, plugins);

    progress?.stop("Collected information.");

    if (!this.jsonEnabled()) {
      for (const [title, describe] of SECTIONS) {
        log.step(title);

        log.message(describe(info).join("\n"));
      }

      if (hasText(info.project.appConfigFile)) {
        log.info(
          `When you contact support, attach ${info.project.appConfigFile} along with this output.`,
        );
      }
    }

    return info;
  }
}
