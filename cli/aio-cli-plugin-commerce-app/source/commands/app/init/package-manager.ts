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
import { join } from "node:path";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { emphasize } from "@adobe/aio-cli-lib-commerce/output";
import {
  getPackageManager,
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";
import { coerce } from "semver";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import type { PackageManagerName } from "@adobe/aio-cli-lib-commerce/project";

/** The package managers `--package-manager` takes. */
export const PACKAGE_MANAGERS = [
  "npm",
  "pnpm",
  "yarn",
  "bun",
] as const satisfies readonly PackageManagerName[];

/** The lock files of the package managers init installs with, and the manager of each. */
// Not package-manager-detector's LOCKS, which also maps pnpm-workspace.yaml, a file init must keep.
export const LOCK_FILES = new Map<string, PackageManagerName>([
  ["package-lock.json", "npm"],
  ["npm-shrinkwrap.json", "npm"],
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
]);

/** The lock file each package manager writes. */
export const NEW_LOCK_FILES = {
  bun: "bun.lock",
  npm: "package-lock.json",
  pnpm: "pnpm-lock.yaml",
  yarn: "yarn.lock",
} satisfies Record<PackageManagerName, string>;

/**
 * The package manager a `packageManager` field of `package.json` names, such as `pnpm` for
 * `pnpm@9.0.0`, or `undefined` for a field without one init installs with.
 *
 * @param field - The field's value.
 */
export function namedPackageManager(field: string | undefined) {
  const name = field?.split("@")[0];
  return PACKAGE_MANAGERS.find((manager) => manager === name);
}

/**
 * The package manager the folder already uses: the one its `packageManager` field names, which
 * outranks the lock files, else the one of its lock file.
 *
 * @param root - The folder.
 *
 * @returns The package manager and what names it, or `undefined` when nothing does.
 */
async function findFolderPackageManager(root: string) {
  const field = (await new ProjectDraft(root).readPackageJson())
    ?.packageManager;
  const named = namedPackageManager(field);

  if (named !== undefined) {
    return {
      name: named,
      source: "the packageManager field of package.json",
    };
  }

  const lock = [...LOCK_FILES].find(([file]) => existsSync(join(root, file)));
  return lock && { name: lock[1], source: lock[0] };
}

/**
 * Checks that the package manager is installed, and that a Yarn is Yarn 1.
 *
 * @param root - The folder it runs in.
 * @param name - The package manager.
 * @param diagnostics - The command's diagnostics.
 *
 * @throws A {@link CommandError} `package-manager-missing` If it isn't installed, or
 * `unsupported-package-manager` If it is Yarn 2 or later.
 */
async function requireUsablePackageManager(
  root: string,
  name: PackageManagerName,
  diagnostics: Diagnostics,
) {
  const packageManager = await getPackageManager(root, {
    diagnostics,
    packageManager: name,
  });
  const version = await packageManager.version();

  if (version === undefined) {
    throw new CommandError({
      code: "package-manager-missing",
      details: { packageManager: name },
      hint: `Install ${name}, or pass another --package-manager.`,
      message: `${name} isn't installed.`,
    });
  }

  if (name === "yarn" && (coerce(version)?.major ?? 1) >= 2) {
    throw new CommandError({
      code: "unsupported-package-manager",
      details: { packageManager: name, version },
      hint: "Pass npm, pnpm or bun with --package-manager, or switch to Yarn 1.",
      message: `init doesn't support Yarn ${emphasize(version)} yet, only Yarn 1.`,
    });
  }
}

/**
 * The package manager init installs with in `root`: the one `--package-manager` names, unless the
 * folder already uses another, which init keeps with a warning.
 *
 * @param root - The folder init sets up.
 * @param chosen - The value of `--package-manager`.
 * @param output - The command's output, for the warning.
 * @param diagnostics - The command's diagnostics.
 *
 * @returns The package manager, or `undefined` without `--package-manager`, so init detects it.
 * @throws A {@link CommandError} `package-manager-missing` If the chosen package manager isn't
 * installed, or `unsupported-package-manager` If it is Yarn 2 or later.
 */
export async function pickPackageManager(
  root: string,
  chosen: PackageManagerName | undefined,
  output: Output,
  diagnostics: Diagnostics,
) {
  if (chosen === undefined) {
    return;
  }

  const existing = await findFolderPackageManager(root);

  if (existing !== undefined && existing.name !== chosen) {
    output.log.warn(
      `The folder already uses ${existing.name}, with ${existing.source}, so init installs with ${existing.name} instead of ${chosen}.`,
    );
    return existing.name;
  }

  await requireUsablePackageManager(root, chosen, diagnostics);
  return chosen;
}
