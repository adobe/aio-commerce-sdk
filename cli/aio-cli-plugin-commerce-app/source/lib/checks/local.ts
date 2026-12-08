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

import { isDeepStrictEqual } from "node:util";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import { ProjectDraft } from "@adobe/aio-cli-lib-commerce/project";
import { parse as parseYaml } from "yaml";

import {
  createFailedCheck,
  createSkippedChecks,
  GROUPS,
  labelChecks,
  SYNC_FIX,
} from "#lib/checks/common";
import { checkActionReferences } from "#lib/checks/references";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#lib/encryption";
import { findMigrations } from "#lib/migrations";
import { describeProject } from "#lib/project";
import { reconcileProject } from "#lib/sync/reconcile";
import { describeMissingTypeScriptRule } from "#lib/sync/webpack";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";
import type { Check } from "#lib/checks/common";
import type { WebpackTypeScript } from "#lib/sync/webpack";

const YAML_FILE = /\.ya?ml$/u;

/** What a file's content means: its parsed value for JSON and YAML, its text for anything else. */
function meaning(path: string, content: string): unknown {
  if (path.endsWith(".json")) {
    return JSON.parse(content);
  }

  return YAML_FILE.test(path) ? parseYaml(content) : content;
}

/**
 * Whether the draft changes a file's meaning from what is on disk. Content that doesn't parse
 * compares as text.
 *
 * @param disk - A draft without changes, which reads the files as they are on disk.
 * @param files - The draft with the changes.
 * @param path - The file.
 */
async function changesMeaning(
  disk: ProjectDraft,
  files: ProjectDraft,
  path: string,
) {
  if (path === "package.json") {
    return !isDeepStrictEqual(
      await disk.readPackageJson(),
      await files.readPackageJson(),
    );
  }

  const [before, after] = await Promise.all([
    disk.read(path),
    files.read(path),
  ]);

  if (before === undefined || after === undefined) {
    return before !== after;
  }

  try {
    return !isDeepStrictEqual(meaning(path, before), meaning(path, after));
  } catch {
    return before !== after;
  }
}

/**
 * Runs the `drift` check: whether sync would change the meaning of any file.
 *
 * @param files - The draft with the changes a sync would make.
 */
async function checkDrift(files: ProjectDraft) {
  const disk = new ProjectDraft(files.root);
  const changes = files.changes();
  const changed = await Promise.all(
    changes.map(async ({ path }) => await changesMeaning(disk, files, path)),
  );
  const paths = changes
    .filter((_, index) => changed[index])
    .map(({ path }) => path);

  if (paths.length === 0) {
    return {
      message: "The project's files match what app.commerce.config needs.",
      name: "drift",
      status: "passed",
    } satisfies Check;
  }

  return {
    files: paths,
    fix: SYNC_FIX,
    message: `Sync would change these files:\n${formatList(paths)}`,
    name: "drift",
    status: "failed",
  } satisfies Check;
}

/**
 * The `encryption-key` check: the key is valid when a config field is a password.
 *
 * @param root - The project root.
 * @param needed - Whether a config field is a password.
 */
export async function checkEncryptionKey(root: string, needed: boolean) {
  if (!needed) {
    return {
      message: "No config field is a password, so no encryption key is needed.",
      name: "encryption-key",
      status: "passed",
    } satisfies Check;
  }

  try {
    await requireValidEncryptionKey(root);
  } catch (error) {
    const check = createFailedCheck("encryption-key", error);
    return error instanceof CommandError &&
      error.code === "encryption-key-not-set"
      ? { ...check, fix: SYNC_FIX }
      : check;
  }

  return {
    message: `${ENCRYPTION_KEY_ENV_VAR}, which the actions with password fields read, is valid.`,
    name: "encryption-key",
    status: "passed",
  } satisfies Check;
}

/**
 * The `migrate` check: `aio commerce app migrate` would change nothing.
 *
 * @param root - The project root.
 * @param libAppTooOld - Whether the project's lib-app is too old, which migrate upgrades.
 */
async function migrateCheck(root: string, libAppTooOld: boolean) {
  let names: string[];
  try {
    const migrations = await findMigrations(root);
    names = migrations.map(({ name }) => name);
  } catch (error) {
    return createFailedCheck("migrate", error);
  }

  if (libAppTooOld) {
    names.push("lib-app");
  }

  if (names.length === 0) {
    return {
      message: "The app project has nothing to migrate.",
      name: "migrate",
      status: "passed",
    } satisfies Check;
  }

  return {
    fix: { command: ["aio", "commerce", "app", "migrate"] },
    message: `${names.length} ${names.length === 1 ? "migration applies" : "migrations apply"} to the app project.\n${formatList(names)}`,
    name: "migrate",
    status: "failed",
  } satisfies Check;
}

/**
 * The `webpack` check: App Builder's webpack build compiles TypeScript actions, when the actions
 * are TypeScript.
 */
function webpackCheck(webpack: WebpackTypeScript) {
  if (webpack.status === "not-needed") {
    return {
      message:
        "The actions are JavaScript, so webpack needs no TypeScript rule.",
      name: "webpack",
      status: "passed",
    } satisfies Check;
  }

  if (webpack.status === "missing") {
    const { message, remediation } = describeMissingTypeScriptRule(
      webpack.path,
    );
    return {
      message,
      name: "webpack",
      remediation,
      status: "warning",
    } satisfies Check;
  }

  if (webpack.status === "created") {
    return {
      fix: SYNC_FIX,
      message: `The project has no webpack config that compiles TypeScript actions. Sync creates ${webpack.path}.`,
      name: "webpack",
      status: "failed",
    } satisfies Check;
  }

  return {
    message: `${webpack.path} compiles TypeScript actions.`,
    name: "webpack",
    status: "passed",
  } satisfies Check;
}

/**
 * Runs the local checks in order, under the heading of the project's files. A check that can't
 * run is skipped. Never throws.
 *
 * @param root - The project root.
 */
export async function runLocalChecks(root: string) {
  let description: ProjectDescription;
  try {
    description = await describeProject(root);
  } catch (error) {
    return labelChecks(GROUPS.local, [
      createFailedCheck("lib-app", error),
      await migrateCheck(
        root,
        error instanceof CommandError && error.code === "lib-app-too-old",
      ),
      ...createSkippedChecks([
        "drift",
        "action-references",
        "encryption-key",
        "webpack",
      ]),
    ]);
  }

  let drift: Check;
  let webpack: Check;
  try {
    const reconciliation = await reconcileProject(root, description);
    drift = await checkDrift(reconciliation.files);
    webpack = webpackCheck(reconciliation.webpack);
  } catch (error) {
    drift = createFailedCheck("drift", error);
    [webpack] = createSkippedChecks(["webpack"]);
  }

  return labelChecks(GROUPS.local, [
    await migrateCheck(root, false),
    drift,
    await checkActionReferences(root, description.actionReferences),
    await checkEncryptionKey(root, description.after.encryptionKey),
    webpack,
  ]);
}
