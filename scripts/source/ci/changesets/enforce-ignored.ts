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

import { readConfig } from "@changesets/config";
import { readChangesets } from "@changesets/read";
import { getPackages } from "@manypkg/get-packages";

import { runGitHubScript } from "#ci/release/utils";

import type { AsyncFunctionArguments } from "#ci/release/types";

const PRIVATE_PACKAGE_FOLDERS = ["packages-internal", "packages-private"];
const FOLDER_NAMES = PRIVATE_PACKAGE_FOLDERS.map((folder) => `${folder}/`).join(
  " and ",
);
const UNVERSIONED = "0.0.0";
const PATH_SEPARATOR = /[\\/]/u;

function section(heading: string, lines: string[]) {
  return lines.length > 0 ? [[heading, ...lines].join("\n")] : [];
}

/**
 * Fails the job when a pending changeset names an ignored package, when a package in `packages-internal/` or
 * `packages-private/` isn't ignored, or when an ignored package's version isn't `0.0.0`. It expands `ignore` globs the
 * way Changesets does.
 */
export default async function main(core: AsyncFunctionArguments["core"]) {
  return await runGitHubScript(core, async () => {
    const workspaceRoot = process.env.GITHUB_WORKSPACE ?? process.cwd();
    const packages = await getPackages(workspaceRoot);
    const { config, errors } = await readConfig(workspaceRoot, packages);

    if (errors) {
      core.setFailed(
        [".changeset/config.json is invalid:", ...errors].join("\n"),
      );
      return;
    }

    const ignored = new Set(config.ignore);
    const changesets = await readChangesets(workspaceRoot);

    const namingIgnored = changesets.flatMap(({ id, releases }) => {
      const names = releases
        .map(({ name }) => name)
        .filter((name) => ignored.has(name));

      return names.length > 0 ? [`${id}: ${names.join(", ")}`] : [];
    });

    const notIgnored = packages.packages
      .filter(
        ({ packageJson, relativeDir }) =>
          PRIVATE_PACKAGE_FOLDERS.includes(
            relativeDir.split(PATH_SEPARATOR)[0] ?? "",
          ) && !ignored.has(packageJson.name),
      )
      .map(({ packageJson }) => packageJson.name);

    const versioned = packages.packages
      .filter(
        ({ packageJson }) =>
          ignored.has(packageJson.name) && packageJson.version !== UNVERSIONED,
      )
      .map(({ packageJson }) => `${packageJson.name}: ${packageJson.version}`);

    const problems = [
      ...section(
        "These changesets name ignored packages, which are never released. Move each change to the published packages it affects:",
        namingIgnored,
      ),
      ...section(
        `Add these packages in ${FOLDER_NAMES} to ignore in .changeset/config.json:`,
        notIgnored,
      ),
      ...section(
        `Set the version of these ignored packages to ${UNVERSIONED}:`,
        versioned,
      ),
    ];

    if (problems.length > 0) {
      core.setFailed(problems.join("\n\n"));
      return;
    }

    core.info(
      `No changeset names an ignored package, every package in ${FOLDER_NAMES} is ignored, and every ignored package is at ${UNVERSIONED}.`,
    );
  });
}
