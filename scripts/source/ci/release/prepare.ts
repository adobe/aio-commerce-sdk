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

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { runGitHubScript } from "#ci/release/utils";

import type { AsyncFunctionArguments } from "#ci/release/types";

const DEFAULT_SNAPSHOT_TAG = "beta";
const STATUS_OUTPUT_FILE = "changeset-status.json";

/** Minimal shape of `changeset status --output`, just enough to detect pending changesets. */
type ChangesetStatus = {
  changesets: unknown[];
};

export default async function main(
  core: AsyncFunctionArguments["core"],
  exec: AsyncFunctionArguments["exec"],
) {
  return await runGitHubScript(
    core,
    async () => await prepareSnapshot(core, exec),
  );
}

/**
 * Prepares the snapshot release by fetching the release branch (needed for
 * changeset status comparison), generating the changeset status file, and
 * applying snapshot versions. This must run before the build step so that
 * .build/package.json files get the snapshot versions.
 */
async function prepareSnapshot(
  core: AsyncFunctionArguments["core"],
  exec: AsyncFunctionArguments["exec"],
) {
  const snapshotTag = process.env.SNAPSHOT_TAG || DEFAULT_SNAPSHOT_TAG;
  const workspaceRoot = process.env.GITHUB_WORKSPACE ?? process.cwd();
  const statusFile = join(workspaceRoot, STATUS_OUTPUT_FILE);

  // Unshallow the clone and fetch the release branch so changeset status can
  // find where HEAD diverged from baseBranch via git merge-base.
  try {
    await exec.exec("git", ["fetch", "--unshallow"]);
    await exec.exec("git", ["fetch", "origin", "release:release"]);
  } catch {
    core.warning(
      "Could not fetch release branch. Changeset status may fail if baseBranch is not available.",
    );
  }

  await exec.exec("pnpm", ["changeset", "status", "--output", statusFile]);
  core.info(`Changeset status written to ${statusFile}`);

  const status = JSON.parse(
    readFileSync(statusFile, "utf-8"),
  ) as ChangesetStatus;
  const hasChangesets = status.changesets.length > 0;

  // `changeset version` exits 1 (instead of no-op'ing with 0) when there are no
  // unreleased changesets, which would otherwise fail this step on every
  // no-op snapshot run.
  const versionExitCode = await exec.exec(
    "pnpm",
    ["changeset", "version", "--snapshot", snapshotTag],
    { ignoreReturnCode: true },
  );

  if (versionExitCode !== 0) {
    if (hasChangesets || versionExitCode !== 1) {
      throw new Error(
        `"changeset version --snapshot ${snapshotTag}" failed with exit code ${versionExitCode}.`,
      );
    }

    core.info("No pending changesets. Skipping snapshot version bump.");
    return;
  }

  core.info(`Snapshot versions applied with tag "${snapshotTag}".`);
}
