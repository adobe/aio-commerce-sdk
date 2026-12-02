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

import { detectPackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import { dependencyTypes, parse as parseLock } from "lockparse";
import { LOCKS } from "package-manager-detector/constants";

import { CommandError } from "#base/error";
import { formatTree } from "#output/style";
import { run } from "#process";

import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import type { Log } from "#output/log";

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
 * @param packageManager - The project's package manager.
 * @param readFileOf - The content of a file of the project, by path, or `undefined` when it has none.
 * @param name - The name of the dependency.
 */
export async function lockedVersion(
  packageManager: PackageManager,
  readFileOf: (path: string) => string | undefined,
  name: string,
) {
  let lock: { content: string; file: string } | undefined;
  for (const file of READABLE_LOCKS) {
    const content =
      LOCKS[file] === packageManager ? readFileOf(file) : undefined;

    if (content !== undefined) {
      lock = { content, file };
      break;
    }
  }

  if (!lock) {
    return;
  }

  const packageJson = readFileOf("package.json");
  try {
    const { root } = await parseLock(
      lock.content,
      lock.file === "npm-shrinkwrap.json" ? "npm" : lock.file,
      packageJson ? JSON.parse(packageJson) : undefined,
    );

    return dependencyTypes
      .flatMap((type) => root[type])
      .find((dependency) => dependency.name === name)?.version;
  } catch {
    // A lock that lockparse can't read pins nothing, and the check after the install decides.
  }
}

/**
 * Runs a package manager command line in the project at `root`, with its output on stderr.
 *
 * @param commandLine - The command line, from scripting-utils, such as `getProjectInstallCommand`.
 * @param root - The project's folder.
 * @throws A {@link CommandError} If it fails.
 */
export async function runPackageManager(
  { args, command }: { args: string[]; command: string },
  root: string,
) {
  try {
    await run(command, args, root);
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

/** What a command prints after the package manager succeeded. */
export const INSTALLED_MESSAGE = "Dependencies installed successfully";

/**
 * Installs packages with {@link runPackageManager}, and prints the packages before and the success after.
 *
 * @param root - The project's folder.
 * @param packageManager - The project's package manager.
 * @param packages - The packages that the command line installs, for the message.
 * @param commandLine - The command line, from scripting-utils: `getProjectInstallCommand` for
 * the packages `package.json` declares, or `getInstallCommand` to add packages.
 * @param log - Where it prints for people.
 * @throws A {@link CommandError} If the package manager fails.
 */
export async function installPackages(
  root: string,
  packageManager: PackageManager,
  packages: string[],
  commandLine: { args: string[]; command: string },
  log: Log,
) {
  log.step(
    `Installing the following dependencies with ${packageManager}:\n${formatTree(packages)}\n\nThis may take a few seconds...`,
  );

  await runPackageManager(commandLine, root);
  log.success(INSTALLED_MESSAGE);
}
