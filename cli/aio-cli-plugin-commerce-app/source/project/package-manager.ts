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

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  detectPackageManager,
  getInstallCommand,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { dependencyTypes, parse as parseLock } from "lockparse";
import { LOCKS } from "package-manager-detector/constants";

import { CommandError } from "#base/error";
import { formatTree } from "#output/style";
import { run } from "#process";

import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import type { ParsedDependency } from "lockparse";

/** The files of a folder that decide its package manager: the lock files, `rush.json` and `package.json`. */
const DETECTION_FILES = [...Object.keys(LOCKS), "rush.json", "package.json"];

/**
 * Detects the package manager of a project that isn't on disk yet, as `detectPackageManager` of
 * scripting-utils would once its files are written.
 *
 * @param readFileOf - The content of a file of the project, by path, or `undefined` when it has none.
 */
export async function detectPackageManagerOfFiles(
  readFileOf: (path: string) => string | undefined,
) {
  const dir = await mkdtemp(join(tmpdir(), "aio-commerce-detect-"));
  try {
    await Promise.all(
      DETECTION_FILES.map(async (name) => {
        const content = readFileOf(name);

        if (content !== undefined) {
          await writeFile(join(dir, name), content);
        }
      }),
    );

    return await detectPackageManager(dir, { stopDir: dir });
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

/** The lock files `lockparse` reads, by name, in the order a package manager prefers them. */
const READABLE_LOCKS = [
  "npm-shrinkwrap.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
];

/**
 * The version of a direct dependency that the lock file of `packageManager` pins, or `undefined`
 * when the project has no lock file `lockparse` can read for it, or the lock doesn't pin the package.
 *
 * @param readFileOf - The content of a file of the project, by path, or `undefined` when it has none.
 */
export async function lockedVersion(
  packageManager: PackageManager,
  readFileOf: (path: string) => string | undefined,
  name: string,
) {
  const lockFile = READABLE_LOCKS.find(
    (file) => LOCKS[file] === packageManager && readFileOf(file) !== undefined,
  );

  const lock = lockFile === undefined ? undefined : readFileOf(lockFile);

  if (lockFile === undefined || lock === undefined) {
    return;
  }

  const packageJson = readFileOf("package.json");
  let root: ParsedDependency;

  try {
    ({ root } = await parseLock(
      lock,
      lockFile === "npm-shrinkwrap.json" ? "npm" : lockFile,
      packageJson ? JSON.parse(packageJson) : undefined,
    ));
  } catch {
    return;
  }

  return dependencyTypes
    .flatMap((type) => root[type])
    .find((dependency) => dependency.name === name)?.version;
}

/**
 * Runs a package manager command line in the project at `root`, with its output on stderr.
 * @throws A {@link CommandError} If it fails.
 */
async function runInstall(
  { args, command }: { args: string[]; command: string },
  root: string,
) {
  try {
    await run(command, args, { cwd: root, output: "stderr" });
  } catch (error) {
    const line = [command, ...args].join(" ");
    throw new CommandError(
      {
        code: "install-failed",
        hint: `Run \`${line}\` in ${root} to see why.`,
        message: `\`${line}\` failed.`,
      },
      { cause: error },
    );
  }
}

/** What a command prints before it runs the package manager, as the deprecated lib-app binary worded it. */
export function installingMessage(
  packageManager: PackageManager,
  packages: string[],
) {
  return `Installing the following dependencies with ${packageManager}:\n${formatTree(packages)}\n\nThis may take a few seconds...`;
}

/** What a command prints after the package manager succeeded. */
export const INSTALLED_MESSAGE = "Dependencies installed successfully";

/** Installs the packages that the project's `package.json` declares. */
export async function installDeclared(
  packageManager: PackageManager,
  root: string,
) {
  await runInstall(getProjectInstallCommand(packageManager), root);
}

/** Adds packages, such as `name@range`, to the project's dependencies. */
export async function addPackages(
  packageManager: PackageManager,
  packages: string[],
  root: string,
) {
  await runInstall(getInstallCommand(packageManager, packages), root);
}
