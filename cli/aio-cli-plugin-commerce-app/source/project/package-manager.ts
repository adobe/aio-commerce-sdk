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

import { existsSync, realpathSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { dependencyTypes, parse as parseLock } from "lockparse";
import { resolveCommand } from "package-manager-detector/commands";
import { LOCKS } from "package-manager-detector/constants";
import { detect, getUserAgent } from "package-manager-detector/detect";
import { satisfies, validRange } from "semver";

import { CommandError } from "#base/error";
import { hasText } from "#base/text";
import { formatList } from "#output/style";
import { runPackageManagerProcess } from "#project/package-manager-process";

import type { ParsedDependency } from "lockparse";
import type { Agent } from "package-manager-detector";

const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

/** A package manager the plugin can run. */
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

/** The package manager of a project and the variant its lock file names, such as `yarn@berry`. */
export type ProjectPackageManager = { agent: Agent; name: PackageManager };

function isPackageManager(value: unknown): value is PackageManager {
  return PACKAGE_MANAGERS.some((name) => name === value);
}

/**
 * Detects the project's package manager from its lock file, else the one that runs the CLI, else npm.
 * @param stopDir - The last folder to look for a lock file in, from `root` up.
 */
export async function detectPackageManager(root: string, stopDir?: string) {
  const detected = await detect({ cwd: root, stopDir });

  if (detected && isPackageManager(detected.name)) {
    return {
      agent: detected.agent,
      name: detected.name,
    } satisfies ProjectPackageManager;
  }

  const userAgent = getUserAgent();

  return (
    isPackageManager(userAgent)
      ? { agent: userAgent, name: userAgent }
      : { agent: "npm", name: "npm" }
  ) satisfies ProjectPackageManager;
}

/** The files of a folder that decide its package manager: the lock files, `rush.json` and `package.json`. */
const DETECTION_FILES = [...Object.keys(LOCKS), "rush.json", "package.json"];

/**
 * Detects the package manager of a project that isn't on disk yet, as {@link detectPackageManager}
 * would once its files are written.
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

    return await detectPackageManager(dir, dir);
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
  packageManager: ProjectPackageManager,
  readFileOf: (path: string) => string | undefined,
  name: string,
) {
  const lockFile = READABLE_LOCKS.find(
    (file) =>
      LOCKS[file] === packageManager.name && readFileOf(file) !== undefined,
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
      hasText(packageJson) ? JSON.parse(packageJson) : undefined,
    ));
  } catch {
    return;
  }

  return dependencyTypes
    .flatMap((type) => root[type])
    .find((dependency) => dependency.name === name)?.version;
}

/**
 * The folder of a package that the project resolves from its `node_modules` folders, as Node
 * does, or `undefined` when it has none.
 */
export function findPackageDir(root: string, name: string) {
  for (let dir = root; ; dir = dirname(dir)) {
    const packageDir = join(dir, "node_modules", name);

    if (existsSync(join(packageDir, "package.json"))) {
      return realpathSync(packageDir);
    }

    if (dirname(dir) === dir) {
      return;
    }
  }
}

/** The version of a package that the project resolves, or `undefined` when it has none. */
export async function findInstalledVersion(root: string, name: string) {
  const packageDir = findPackageDir(root, name);

  if (!hasText(packageDir)) {
    return;
  }

  const { version } = JSON.parse(
    await readFile(join(packageDir, "package.json"), "utf-8"),
  );

  return typeof version === "string" ? version : undefined;
}

/** Whether the project resolves the package at a version in `range`. Any version satisfies a range that isn't semver, such as a tag or a path. */
export async function isInstalled(root: string, name: string, range: string) {
  const version = await findInstalledVersion(root, name);

  if (version === undefined) {
    return false;
  }

  return (
    validRange(range) === null ||
    satisfies(version, range, { includePrerelease: true })
  );
}

function run(
  { agent }: ProjectPackageManager,
  command: "add" | "install",
  args: string[],
  root: string,
) {
  const resolved = resolveCommand(agent, command, args);
  const commandLine = resolved ?? { args: [command, ...args], command: "npm" };

  if (!runPackageManagerProcess(commandLine.command, commandLine.args, root)) {
    const line = [commandLine.command, ...commandLine.args].join(" ");

    throw new CommandError({
      code: "install-failed",
      hint: `Run \`${line}\` in ${root} to see why.`,
      message: `\`${line}\` failed.`,
    });
  }
}

/** What a command prints before it runs the package manager, as the deprecated lib-app binary worded it. */
export function installingMessage(
  { name }: ProjectPackageManager,
  packages: string[],
) {
  return `Installing the following dependencies with ${name}:\n${formatList(packages)}\n\nThis may take a few seconds...\n`;
}

/** What a command prints after the package manager succeeded. */
export const INSTALLED_MESSAGE = "Dependencies installed successfully";

/** Installs the packages that the project's `package.json` declares. */
export function installDeclared(
  packageManager: ProjectPackageManager,
  root: string,
) {
  run(packageManager, "install", [], root);
}

/** Adds packages, such as `name@range`, to the project's dependencies. */
export function addPackages(
  packageManager: ProjectPackageManager,
  packages: string[],
  root: string,
) {
  run(packageManager, "add", packages, root);
}
