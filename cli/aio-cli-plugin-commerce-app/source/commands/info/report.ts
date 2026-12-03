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

import {
  formatMessage,
  formatTree,
  value,
  wrapText,
} from "@aio-cli-plugin-commerce/common/output/style";

import { NOT_ASSOCIATED_MESSAGE } from "#lib/cams";

import { readFacts, Unreadable } from "./facts";

import type { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import type { Config } from "@oclif/core";
import type { Facts } from "./facts";

/** The line of a fact that could not be read. */
function unknownLine({ error }: Unreadable) {
  return `Unknown: ${error.message}`;
}

/**
 * A list under its label, or `<label>: none` without items, as the report shows other empty facts.
 */
function labeledTree(label: string, items: string[]) {
  return items.length > 0
    ? [`${label}:`, formatTree(items)]
    : [`${label}: none`];
}

/** The lines of the plugins, Node, the package manager, aio and the project's libraries. */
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

/** The lines of the project's root and its app config. */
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

/** The lines of the App Builder workspace and its extension points' actions. */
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

/** The lines of the association, the app's status and its latest runs. */
function camsLines({ cams }: Facts) {
  if (cams instanceof Unreadable) {
    return [unknownLine(cams)];
  }

  if (!cams.associated) {
    return [NOT_ASSOCIATED_MESSAGE];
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

/** The lines of the doctor summary and the checks that didn't pass. */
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
 * @param getToken - Reads the user's access token, for the live checks.
 *
 * @returns The `--json` document, and the same facts as titled sections of lines for people.
 * @throws A {@link CommandError} If the project has no lib-app or no app config file.
 */
export async function collectInfo(
  root: string,
  config: Config,
  getToken: () => Promise<string>,
) {
  const facts = await readFacts(root, config, getToken);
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

/**
 * Formats the report for people on a live terminal: a section per kind of fact, wrapped to fit in a
 * box `columns` wide.
 *
 * @param sections - The titled sections of lines.
 * @param columns - The width of the terminal.
 */
export function formatReport(
  sections: { lines: string[]; title: string }[],
  columns: number,
) {
  const report = sections
    .map(({ lines, title }) => [styleText("bold", title), ...lines].join("\n"))
    .join("\n\n");

  // clack's box takes 9 columns besides the text: guide, borders, padding, and one it may drop.
  return wrapText(formatMessage(report), columns - 9);
}
