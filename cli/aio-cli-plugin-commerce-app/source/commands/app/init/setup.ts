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

import { rm } from "node:fs/promises";
import { join } from "node:path";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import { ProjectDraft } from "@adobe/aio-cli-lib-commerce/project";

import { runLocalChecks } from "#lib/checks/local";
import { installLibraries } from "#lib/packages";
import { describeProject } from "#lib/project";
import { describeSync, syncProject } from "#lib/sync/reconcile";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import type { PackageManagerName } from "@adobe/aio-cli-lib-commerce/project";

/** The `package.json` that `init` creates in a folder without one. */
const NEW_PACKAGE_JSON = {
  name: "my-commerce-app",
  private: true,
  version: "1.0.0",
};

/**
 * Sets the package's name, description and version from the app's metadata and runs sync, then
 * runs the local checks of `doctor` and warns about the ones that don't pass.
 *
 * @param root - The project root.
 * @param metadata - The app's metadata, from its config.
 * @param output - The command's output, where it prints each step.
 * @param diagnostics - The command's diagnostics, which log the package manager's commands.
 */
export async function finishInit(
  root: string,
  metadata: {
    description: string;
    displayName: string;
    id: string;
    version: string;
  },
  output: Output,
  diagnostics?: Diagnostics,
) {
  const { log } = output;
  const files = new ProjectDraft(root);

  await files.editPackageJson((pkg) => {
    pkg.name = metadata.id;
    pkg.description = metadata.description;
    pkg.version = metadata.version;
  });

  await files.commit();
  const synced = await syncProject(root, await describeProject(root), {
    diagnostics,
    output,
  });

  const receipt = describeSync(synced);

  if (receipt !== undefined) {
    log.success(receipt);
  }

  const checks = await runLocalChecks(root);
  const failing = checks.filter(
    ({ status }) => status === "failed" || status === "warning",
  );

  log.success(`Set up ${metadata.displayName} (${metadata.id}) in ${root}.`);

  if (failing.length > 0) {
    log.warn(
      `These checks of the project don't pass yet:\n${formatList(failing.map(({ name }) => name))}`,
    );
    output.next({
      command: ["aio", "commerce", "app", "doctor", "--local"],
      label: "See what they need before you build",
    });
  }

  log.info(
    [
      "Next steps",
      "Select the App Builder workspace to deploy to with `aio app use`.",
      "Deploy the app with `aio app deploy`.",
      "Associate the workspace with a Commerce instance with `aio commerce app associate`.",
      "Install the app there with `aio commerce app install`.",
    ].join("\n"),
  );
}

/**
 * Creates `package.json` when the project has none.
 *
 * @param root - The project root.
 * @param log - Where it prints what it created.
 *
 * @returns Whether it created the file.
 */
export async function ensurePackageJson(root: string, log: Output["log"]) {
  const files = new ProjectDraft(root);

  if ((await files.readPackageJson()) !== undefined) {
    return false;
  }

  await files.editPackageJson((pkg) => {
    Object.assign(pkg, NEW_PACKAGE_JSON);
  });
  await files.commit();
  log.success.tight("Created package.json.");
  return true;
}

/**
 * Installs the SDK and lib-app, and when the install fails, removes the `package.json` that `init`
 * created, which the error's hint then says.
 *
 * @param root - The project root.
 * @param createdPackageJson - Whether `init` created the project's `package.json`.
 * @param output - The command's output, which shows the install.
 * @param diagnostics - The command's diagnostics, which log the package manager's commands.
 * @param packageManager - The package manager to install with, else the project's.
 *
 * @throws A {@link CommandError} If the package manager fails, with the original error as `cause`.
 */
export async function installLibrariesOrUndo(
  root: string,
  createdPackageJson: boolean,
  output: Output,
  diagnostics: Diagnostics,
  packageManager?: PackageManagerName,
) {
  try {
    await installLibraries(root, output, { diagnostics, packageManager });
  } catch (error) {
    if (!createdPackageJson) {
      throw error;
    }

    await rm(join(root, "package.json"));

    const failure = CommandError.from(error);
    const note = "Removed the package.json that init created.";
    throw new CommandError(
      {
        code: failure.code,
        details: failure.details,
        exit: failure.exit,
        hint: failure.hint === undefined ? note : `${failure.hint} ${note}`,
        message: failure.message,
        next: failure.next,
        possibleCauses: failure.possibleCauses,
        processOutput: failure.processOutput,
        retryAfterMs: failure.retryAfterMs,
        retryable: failure.retryable,
        rows: failure.rows,
      },
      { cause: error },
    );
  }
}
