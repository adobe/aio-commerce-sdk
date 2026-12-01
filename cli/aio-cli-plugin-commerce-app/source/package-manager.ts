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
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { resolveCommand } from "package-manager-detector/commands";
import { detect, getUserAgent } from "package-manager-detector/detect";
import { satisfies, validRange } from "semver";

import { CommandError } from "#command-error";
import { runPackageManagerProcess } from "#package-manager-process";
import { formatList } from "#style";

import type { Agent } from "package-manager-detector";

const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

/** A package manager the plugin can run. */
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

/** The package manager of a project and the variant its lock file names, such as `yarn@berry`. */
export type ProjectPackageManager = { agent: Agent; name: PackageManager };

function isPackageManager(value: unknown): value is PackageManager {
  return PACKAGE_MANAGERS.includes(value as PackageManager);
}

/** Detects the project's package manager from its lock file, else the one that runs the CLI, else npm. */
export async function detectPackageManager(
  root: string,
): Promise<ProjectPackageManager> {
  const detected = await detect({ cwd: root });
  if (detected && isPackageManager(detected.name)) {
    return { agent: detected.agent, name: detected.name };
  }

  const userAgent = getUserAgent();
  return isPackageManager(userAgent)
    ? { agent: userAgent, name: userAgent }
    : { agent: "npm", name: "npm" };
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
  if (!packageDir) {
    return;
  }

  const { version } = JSON.parse(
    await readFile(join(packageDir, "package.json"), "utf8"),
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
