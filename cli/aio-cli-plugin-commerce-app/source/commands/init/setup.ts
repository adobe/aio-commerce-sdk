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

import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { formatTree } from "@aio-cli-plugin-commerce/common/output/style";
import {
  readEnvFile,
  writeEnvValues,
} from "@aio-commerce-sdk/scripting-utils/env";
import { note } from "@clack/prompts";

import { ProjectFiles, writeChanges } from "#lib/files";
import { syncProject } from "#lib/sync/reconcile";

import { CONFIG_NAME } from "./config";

import type { Output } from "@aio-cli-plugin-commerce/common/output/streams";

/**
 * The variables that make aio reload the config after pre-app-build and fail the build when the
 * hook fails.
 */
const HOOK_VARIABLES = {
  AIO_FAIL_ON_HOOK_ERROR: "pre-app-build",
  AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build",
};

/** The `package.json` that `init` creates in a folder without one. */
const NEW_PACKAGE_JSON = {
  name: "my-commerce-app",
  private: true,
  version: "1.0.0",
};

/** Writes the {@link HOOK_VARIABLES} that the project's `.env` file doesn't set yet. */
async function setHookVariables(root: string) {
  const envPath = join(root, ".env");
  const current = (await readEnvFile(envPath)) ?? {};

  await writeEnvValues(
    envPath,
    Object.fromEntries(
      Object.entries(HOOK_VARIABLES).filter(
        ([name]) => current[name] === undefined,
      ),
    ),
  );
}

/**
 * Sets the package's name, description and version from the app's metadata, sets the hook variables
 * and runs sync.
 *
 * @param root - The project root.
 * @param metadata - The app's metadata, from its config.
 * @param output - The command's output.
 */
export async function finishInit(
  root: string,
  metadata: { description: string; id: string; version: string },
  output: Output,
) {
  const { log } = output;
  const files = new ProjectFiles(root);

  await files.editPackageJson((pkg) => {
    pkg.name = metadata.id;
    pkg.description = metadata.description;
    pkg.version = metadata.version;
  });

  await writeChanges(root, files.changes());
  await setHookVariables(root);

  await syncProject(root, { log });
  log.success("Initialization complete!");

  note(
    formatTree([
      `Review and customize ${CONFIG_NAME}.*`,
      "Build and deploy your app",
    ]),
    "Next steps",
    { output: output.stdout },
  );
}

/**
 * Creates `package.json` when the project has none.
 *
 * @param root - The project root.
 * @param log - Where it prints what it created.
 */
export async function ensurePackageJson(root: string, log: Output["log"]) {
  const path = join(root, "package.json");

  if (existsSync(path)) {
    return;
  }

  log.warn.tight("package.json not found. Creating one...");
  await writeFile(path, `${JSON.stringify(NEW_PACKAGE_JSON, null, 2)}\n`);
  log.success.tight("Wrote package.json");
}
