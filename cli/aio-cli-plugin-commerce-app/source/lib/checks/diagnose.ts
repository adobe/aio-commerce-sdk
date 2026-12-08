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

import { GROUPS, labelChecks } from "#lib/checks/common";
import { runLiveChecks } from "#lib/checks/live";
import { runLocalChecks } from "#lib/checks/local";
import {
  checkLatestVersions,
  checkPluginAppVersion,
} from "#lib/checks/versions";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Config } from "@oclif/core";
import type { ResolvedInstance } from "#lib/aio/instance";

/** What the checks of the services need. */
type ServiceReads = {
  /** Reads the user's access token. */
  getToken: () => Promise<string>;

  /** Reads the instance the project's `.aio` or the saved default selects. */
  readSaved: () => Promise<ResolvedInstance | null>;

  /** The command's diagnostics, which log each request. */
  diagnostics: Diagnostics;

  /** The instance that `--instance` names, which the association must match. */
  instance?: ResolvedInstance | null;
};

/**
 * Runs the checks of `aio commerce app doctor --local`: the project's files and aio's app plugin.
 * Never throws.
 *
 * @param root - The project root.
 * @param config - The configuration of the running CLI, with its plugins.
 */
export async function checkProjectFiles(root: string, config: Config) {
  return [
    ...(await runLocalChecks(root)),
    ...labelChecks(GROUPS.local, [checkPluginAppVersion(config)]),
  ];
}

/**
 * Runs the checks of `aio commerce app doctor`: those of {@link checkProjectFiles}, then the
 * workspace, the login, the association, the installation and the latest aio versions. Never
 * throws.
 *
 * @param root - The project root.
 * @param config - The configuration of the running CLI, with its plugins.
 * @param services - What the checks of the services need.
 *
 * @returns The checks in order, and what the live checks read from CAMS.
 */
export async function diagnoseProject(
  root: string,
  config: Config,
  { diagnostics, getToken, instance, readSaved }: ServiceReads,
) {
  const [files, live, latest] = await Promise.all([
    checkProjectFiles(root, config),
    runLiveChecks(getToken, readSaved, diagnostics, instance),
    checkLatestVersions(config, diagnostics),
  ]);

  return {
    cams: live.cams,
    checks: [...files, ...live.checks, ...labelChecks(GROUPS.live, [latest])],
  };
}
