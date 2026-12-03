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

import { join } from "node:path";

import { readChangesets } from "@changesets/read";

import { readJson, runGitHubScript } from "../release/utils.ts";

import type { AsyncFunctionArguments } from "../release/types.ts";

/** The part of `.changeset/config.json` this check reads. */
type ChangesetConfig = {
  ignore: string[];
};

/** Fails the job when a pending changeset names a package that Changesets ignores. */
export default async function main(core: AsyncFunctionArguments["core"]) {
  return await runGitHubScript(core, async () => {
    const workspaceRoot = process.env.GITHUB_WORKSPACE ?? process.cwd();
    const { ignore } = await readJson<ChangesetConfig>(
      join(workspaceRoot, ".changeset/config.json"),
    );

    const changesets = await readChangesets(workspaceRoot);
    const offending = changesets.flatMap(({ id, releases }) => {
      const names = releases
        .map(({ name }) => name)
        .filter((name) => ignore.includes(name));

      return names.length > 0 ? [`${id}: ${names.join(", ")}`] : [];
    });

    if (offending.length > 0) {
      core.setFailed(
        [
          "These changesets name packages that are never released. Put each change on the published packages it affects:",
          ...offending,
        ].join("\n"),
      );
      return;
    }

    core.info("No changeset names an ignored package.");
  });
}
