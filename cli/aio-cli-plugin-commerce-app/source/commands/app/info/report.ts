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

import { Unreadable } from "#commands/app/info/facts";

import type { Output, Row } from "@adobe/aio-cli-lib-commerce/output";
import type { Facts } from "#commands/app/info/facts";

/** The value of a fact that could not be read. */
function unknown({ error }: Unreadable) {
  return `Unknown. ${error.message}`;
}

/** Items as the value of one row, one per line, or `none`. */
function lines(items: string[]) {
  return items.join("\n") || "none";
}

/** The rows of the plugins, aio, Node and the package manager, then of the project's libraries. */
function versionRows({ versions }: Facts): Row[][] {
  const { aio, libraries, node, packageManager, plugins } = versions;
  const tools: Row[] = [
    [
      "Plugins",
      lines(
        Object.entries(plugins).map(([name, version]) => `${name} ${version}`),
      ),
    ],
    ["aio", `${aio.version ?? "unknown"} on ${aio.os}`],
    [
      "aio plugins",
      lines(
        aio.plugins.map(
          ({ name, type, version }) => `${name} ${version} (${type})`,
        ),
      ),
    ],
    ["Node", node],
    [
      "Package manager",
      packageManager instanceof Unreadable
        ? unknown(packageManager)
        : packageManager,
    ],
  ];
  const projectLibraries: Row = [
    "Libraries",
    libraries instanceof Unreadable
      ? unknown(libraries)
      : lines(
          Object.entries(libraries).map(
            ([name, version]) => `${name} ${version}`,
          ),
        ),
  ];

  return [tools, [projectLibraries]];
}

/** The rows of the app's identity, then of the project's root and its app config. */
function appRows({ appConfig, project }: Facts): Row[][] {
  const { appConfigFile, format, root } = project;
  const config =
    appConfigFile instanceof Unreadable
      ? unknown(appConfigFile)
      : `${appConfigFile}${format instanceof Unreadable ? "" : ` (${format})`}`;

  if (appConfigFile instanceof Unreadable) {
    return [
      [
        ["Root", root],
        ["Config", config],
      ],
    ];
  }

  if (appConfig instanceof Unreadable) {
    return [
      [
        ["Root", root],
        ["Config", config],
        ["App", unknown(appConfig)],
      ],
    ];
  }

  const { domains, metadata } = appConfig;
  return [
    [
      ["Name", `${metadata.displayName} (${metadata.id})`],
      ["Version", metadata.version],
    ],
    [
      ["Root", root],
      ["Config", config],
      ["Domains", domains.join(", ") || "none"],
    ],
  ];
}

/** The rows of the App Builder workspace, then of each extension point and its actions. */
function appBuilderRows({ appBuilder }: Facts): Row[][] {
  const { extensionPoints, workspace } = appBuilder;
  let rows: Row[];

  if (!(workspace instanceof Unreadable)) {
    rows = [
      ["Organization", workspace.orgId],
      ["Project", workspace.projectId],
      ["Workspace", workspace.workspaceId],
    ];
  } else if (workspace.error.code === "workspace-not-selected") {
    rows = [["Workspace", "not selected"]];
  } else {
    rows = [["Workspace", unknown(workspace)]];
  }

  if (extensionPoints instanceof Unreadable) {
    return [rows, [["Extensions", unknown(extensionPoints)]]];
  }

  return [
    rows,
    ...extensionPoints.map(({ id, packages }): Row[] => [
      ["Extension point", id],
      [
        "Actions",
        lines(
          packages.flatMap(({ actions, name }) =>
            actions.map(
              ({ name: action, web }) =>
                `${name}/${action}${web ? " (web action)" : ""}`,
            ),
          ),
        ),
      ],
    ]),
  ];
}

/** The rows of the association, then of the app's status and its latest runs. */
function camsRows({ cams }: Facts): Row[][] {
  if (cams instanceof Unreadable) {
    return [
      [
        [
          "Association",
          cams.error.code === "workspace-not-selected"
            ? "unknown without a workspace"
            : unknown(cams),
        ],
      ],
    ];
  }

  if (!cams.associated) {
    return [[["Association", "not associated"]]];
  }

  const { extensionId, instance, latestRuns, status, version } = cams;
  const runs: string[] = [];

  if (latestRuns.install) {
    runs.push(`install ${latestRuns.install}`);
  }

  if (latestRuns.uninstall) {
    runs.push(`uninstall ${latestRuns.uninstall}`);
  }

  if (latestRuns.upgrade instanceof Unreadable) {
    runs.push(`upgrade ${unknown(latestRuns.upgrade)}`);
  } else if (latestRuns.upgrade) {
    runs.push(`upgrade ${latestRuns.upgrade}`);
  }

  return [
    [
      ["Association", extensionId],
      ["Instance", `${instance.baseUrl} (${instance.type})`],
    ],
    [
      ["Status", status ?? "unknown"],
      ["Version", version ?? "unknown"],
      ["Latest runs", lines(runs)],
    ],
  ];
}

/** The row of the doctor summary, then the rows of the checks that didn't pass. */
function doctorRows({ doctor: { counts, problems } }: Facts): Row[][] {
  return [
    [
      [
        "Checks",
        `${counts.passed} passed, ${counts.warning} warned, ${counts.failed} failed, ${counts.skipped} skipped`,
      ],
    ],
    problems.map(
      ({ message, name, status }): Row => [
        name,
        `${status === "failed" ? "Failed" : "Warning"}. ${message}`,
      ],
    ),
  ];
}

/**
 * Prints what `aio commerce app info` collected for people: a title per kind of fact, with its
 * rows under it. A fact that couldn't be read shows as "Unknown" with its error.
 *
 * @param facts - The facts.
 * @param output - The command's output.
 */
export function printReport(facts: Facts, output: Output) {
  const sections: [string, Row[][]][] = [
    ["Versions", versionRows(facts)],
    ["App", appRows(facts)],
    ["App Builder", appBuilderRows(facts)],
    ["Commerce App Management", camsRows(facts)],
    ["Doctor", doctorRows(facts)],
  ];

  for (const [index, [title, groups]] of sections.entries()) {
    output.print(index === 0 ? title : `\n${title}`);
    output.rows(...groups.filter((rows) => rows.length > 0));
  }
}
