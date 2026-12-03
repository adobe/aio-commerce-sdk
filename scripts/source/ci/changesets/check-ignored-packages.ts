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

import { runGitHubScript } from "../release/utils.ts";

import type { AsyncFunctionArguments } from "../release/types.ts";

/** The folder whose packages must all be ignored by Changesets. */
const PRIVATE_PACKAGES_FOLDER = "packages-private";

/** The version every ignored package keeps. */
const UNVERSIONED = "0.0.0";

/** Splits a relative path into its segments, on POSIX and Windows. */
const PATH_SEPARATOR = /[\\/]/u;

/**
 * Formats a list of problems under a heading, or returns nothing when there are none.
 * @param heading - What the problems have in common.
 * @param lines - One line per problem.
 */
function section(heading: string, lines: string[]) {
  return lines.length > 0 ? [[heading, ...lines].join("\n")] : [];
}

/**
 * Fails the job unless the workspace follows the rule for packages that Changesets ignores: no pending changeset names
 * one, every package in `packages-private/` is one, and each has version `0.0.0`. The `ignore` option is read the way
 * Changesets reads it, globs included.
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
          relativeDir.split(PATH_SEPARATOR)[0] === PRIVATE_PACKAGES_FOLDER &&
          !ignored.has(packageJson.name),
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
        "These changesets name packages that are never released. Put each change on the published packages it affects:",
        namingIgnored,
      ),
      ...section(
        `These packages in ${PRIVATE_PACKAGES_FOLDER}/ are missing from the ignore option of .changeset/config.json:`,
        notIgnored,
      ),
      ...section(
        `These ignored packages must have version ${UNVERSIONED}:`,
        versioned,
      ),
    ];

    if (problems.length > 0) {
      core.setFailed(problems.join("\n\n"));
      return;
    }

    core.info("Changesets and the ignored packages follow the rule.");
  });
}
