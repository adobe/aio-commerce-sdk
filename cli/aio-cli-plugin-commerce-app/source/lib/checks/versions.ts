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

import { createRequestHooks } from "@adobe/aio-cli-lib-commerce";
import { emphasize } from "@adobe/aio-cli-lib-commerce/output";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import ky from "ky";
import { lt } from "semver";
import * as v from "valibot";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Config } from "@oclif/core";
import type { Check } from "#lib/checks/common";

/** The package of the aio CLI. */
const AIO_CLI = "@adobe/aio-cli";

/** The aio plugin of the `aio app` commands, which runs the hooks. */
const PLUGIN_APP = "@adobe/aio-cli-plugin-app";

/** The first plugin-app release that reads the hook variables. */
const MINIMUM_PLUGIN_APP_VERSION = "15.0.0";

/** How to update the aio CLI and the plugins it ships with. */
const UPDATE_AIO = {
  command: ["npm", "install", "-g", AIO_CLI],
  label: "Update aio",
};

/** The npm registry, where `aio update` also reads the latest versions. */
const REGISTRY_URL = "https://registry.npmjs.org";

/** How long the latest version of a package may take to read. */
const REGISTRY_TIMEOUT_MS = 5000;

/** The manifest of a package's latest version, as the npm registry sends it. */
const LatestManifestSchema = v.object({ version: v.string() });

/**
 * The `plugin-app` check: the aio CLI runs a plugin-app that reads the hook variables, so a failing
 * `pre-app-build` hook fails the build.
 *
 * @param config - The configuration of the running CLI, with its plugins.
 */
export function checkPluginAppVersion(config: Config) {
  const version = config.plugins.get(PLUGIN_APP)?.version;

  if (version === undefined) {
    return {
      message: `aio has no ${PLUGIN_APP}, which builds and deploys the app and runs its hooks.`,
      name: "plugin-app",
      next: [UPDATE_AIO],
      status: "failed",
    } satisfies Check;
  }

  if (lt(version, MINIMUM_PLUGIN_APP_VERSION)) {
    return {
      message: `${PLUGIN_APP} ${emphasize(version)} ignores the hook variables, so the build goes on when a hook fails. The hooks need ${emphasize(MINIMUM_PLUGIN_APP_VERSION)} or later.`,
      name: "plugin-app",
      next: [UPDATE_AIO],
      status: "failed",
    } satisfies Check;
  }

  return {
    message: `${PLUGIN_APP} ${emphasize(version)} reads the hook variables.`,
    name: "plugin-app",
    status: "passed",
  } satisfies Check;
}

/**
 * Reads the version of a package's latest release from the npm registry.
 *
 * @param name - The package's name.
 * @param diagnostics - The command's diagnostics, which log the request.
 *
 * @throws An {@link Error} If the registry can't be reached or answers with something else.
 */
async function readLatestVersion(name: string, diagnostics: Diagnostics) {
  const manifest = await ky
    .get(`${REGISTRY_URL}/${name}/latest`, {
      hooks: createRequestHooks(diagnostics),
      retry: 0,
      timeout: REGISTRY_TIMEOUT_MS,
    })
    .json();

  return parseOrThrow(
    LatestManifestSchema,
    manifest,
    `The npm registry sent an invalid manifest for ${name}.`,
  ).version;
}

/**
 * The `aio-updates` check: the aio CLI and plugin-app that run the command are their latest
 * versions. A version behind, or a registry that can't be read, is a warning.
 *
 * @param config - The configuration of the running CLI, with its plugins.
 * @param diagnostics - The command's diagnostics, which log the requests to the npm registry.
 */
export async function checkLatestVersions(
  config: Config,
  diagnostics: Diagnostics,
) {
  const started = performance.now();
  const installed = [AIO_CLI, PLUGIN_APP].flatMap((name) => {
    const version = config.plugins.get(name)?.version;
    return version === undefined ? [] : [{ name, version }];
  });

  let behind: string[];
  try {
    const versions = await Promise.all(
      installed.map(async ({ name, version }) => ({
        latest: await readLatestVersion(name, diagnostics),
        name,
        version,
      })),
    );

    behind = versions
      .filter(({ latest, version }) => lt(version, latest))
      .map(
        ({ latest, name, version }) =>
          `${name} ${emphasize(version)} is behind ${emphasize(latest)}`,
      );
  } catch (error) {
    return {
      durationMs: Math.round(performance.now() - started),
      message: `The latest versions of aio and ${PLUGIN_APP} can't be read from the npm registry. ${stringifyError(error)}`,
      name: "aio-updates",
      status: "warning",
    } satisfies Check;
  }

  const durationMs = Math.round(performance.now() - started);

  if (behind.length === 0) {
    return {
      durationMs,
      message: `aio and ${PLUGIN_APP} are their latest versions.`,
      name: "aio-updates",
      status: "passed",
    } satisfies Check;
  }

  return {
    durationMs,
    message: `${behind.join(", and ")}. Some features may depend on the latest versions, such as the hook variables, which need ${PLUGIN_APP} ${MINIMUM_PLUGIN_APP_VERSION} or later.`,
    name: "aio-updates",
    next: [UPDATE_AIO],
    status: "warning",
  } satisfies Check;
}
