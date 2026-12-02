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
import { relative } from "node:path";

import { listExtensionRuntimeActions } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import { detectPackageManager } from "@aio-commerce-sdk/scripting-utils/project";

import { toCommandError } from "#base/command";
import { formatTree } from "#output/style";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#project/encryption-key";
import { changesMeaning, ProjectFiles } from "#project/files";
import { describeProject, loadLibConfig } from "#project/lib-app";
import { reconcileProject } from "#sync/reconcile";
import { TYPESCRIPT_WEBPACK_CONFIG } from "#sync/webpack";

import type {
  ActionReference,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { DeclaredRuntimeAction } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import type { Log } from "#output/log";
import type { FileChange } from "#project/files";
import type { Reconciliation } from "#sync/reconcile";
import type { WebpackTypeScript } from "#sync/webpack";

/** How a check ended. */
export type CheckStatus = "fail" | "pass" | "skip" | "warn";

/**
 * One check of a diagnosis. `remediation` says what to do when it did not pass, and `fixable`
 * whether `aio commerce app sync` fixes it, as a linter's fixable findings.
 */
export type Check = {
  fixable: boolean;
  message: string;
  name: string;
  remediation?: string;
  scope: "live" | "local";
  status: CheckStatus;
};

const SYNC_COMMAND = "aio commerce app sync";

/** The local checks of `aio commerce app doctor`, in the order it runs them. */
const LOCAL_CHECKS = [
  "drift",
  "action-references",
  "encryption-key",
  "webpack",
];

/** Prints each check for people on `log`, then the checks that sync fixes. */
export function reportChecks(checks: Check[], log: Log) {
  const print: Record<CheckStatus, (message: string) => void> = {
    fail: log.error.tight,
    pass: log.success.tight,
    skip: log.info.tight,
    warn: log.warn.tight,
  };

  for (const { message, name, remediation, status } of checks) {
    const text = [`${name}: ${message}`, remediation]
      .filter(Boolean)
      .join("\n");
    print[status](text);
  }

  const fixable = checks
    .filter((check) => check.fixable)
    .map((check) => check.name);

  if (fixable.length > 0) {
    log.info(
      `Run \`${SYNC_COMMAND}\` to fix these checks:\n${formatTree(fixable)}`,
    );
  }
}

/**
 * A check that passed.
 *
 * @param name - The name of the check.
 * @param scope - Whether it checks the project's files or the app's state in CAMS.
 * @param message - What it found.
 */
export function passedCheck(
  name: string,
  scope: Check["scope"],
  message: string,
) {
  return {
    fixable: false,
    message,
    name,
    scope,
    status: "pass",
  } satisfies Check;
}

/**
 * A check that found a problem.
 *
 * @param name - The name of the check.
 * @param scope - Whether it checks the project's files or the app's state in CAMS.
 * @param status - `fail`, or `warn` for a problem that may not break the app.
 * @param message - What it found.
 * @param options.fixable - Whether `aio commerce app sync` fixes it.
 * @param options.remediation - What to do about it.
 */
export function problemCheck(
  name: string,
  scope: Check["scope"],
  status: "fail" | "warn",
  message: string,
  options: { fixable?: boolean; remediation?: string } = {},
) {
  return {
    fixable: options.fixable ?? false,
    message,
    name,
    remediation: options.remediation,
    scope,
    status,
  } satisfies Check;
}

/**
 * A failed check, with the error's message and hint.
 *
 * @param name - The name of the check.
 * @param scope - Whether it checks the project's files or the app's state in CAMS.
 * @param error - The error that failed it.
 * @param commerceEnv - The deployment type of the Commerce instance the check reads, which picks
 * the hint of a CAMS error about access to it.
 */
export function failedCheck(
  name: string,
  scope: Check["scope"],
  error: unknown,
  commerceEnv?: CommerceEnv,
) {
  const { hint, message } = toCommandError(error, commerceEnv);
  return problemCheck(name, scope, "fail", message, { remediation: hint });
}

/** A check that didn't run because an earlier one failed. */
export function skippedCheck(name: string, scope: Check["scope"]) {
  return {
    fixable: false,
    message: "Skipped because an earlier check failed.",
    name,
    scope,
    status: "skip",
  } satisfies Check;
}

function driftCheck(changes: FileChange[]) {
  const paths = changes
    .filter((change) => changesMeaning(change))
    .map((change) => change.path);

  if (paths.length === 0) {
    return passedCheck(
      "drift",
      "local",
      "The project's files match what app.commerce.config needs.",
    );
  }

  return problemCheck(
    "drift",
    "local",
    "fail",
    `Sync would change ${paths.length} file(s):\n${formatTree(paths)}`,
    { fixable: true },
  );
}

function referenceProblem(
  root: string,
  reference: ActionReference,
  action: DeclaredRuntimeAction | undefined,
) {
  if (!action) {
    return `Runtime action "${reference.action}" is not declared under "runtimeManifest.packages" of ${reference.extensionPointId}`;
  }

  const source = relative(root, action.source);

  if (!action.function) {
    return `Runtime action "${reference.action}" has no "function" in ${source}`;
  }

  if (!existsSync(action.function)) {
    return `Runtime action "${reference.action}" points to "${relative(root, action.function)}" in ${source}, which does not exist`;
  }

  return reference.web && !action.isWebAction
    ? `Runtime action "${reference.action}" must be a web action (set "web: yes" in ${source})`
    : undefined;
}

async function actionReferencesCheck(
  root: string,
  references: ActionReference[],
) {
  const name = "action-references";

  if (references.length === 0) {
    return passedCheck(
      name,
      "local",
      "app.commerce.config references no runtime actions.",
    );
  }

  const ids = new Set(references.map((ref) => ref.extensionPointId));
  let declared: Record<string, Map<string, DeclaredRuntimeAction>>;
  try {
    declared = Object.fromEntries(
      await Promise.all(
        [...ids].map(
          async (id) =>
            [id, await listExtensionRuntimeActions(root, id)] as const,
        ),
      ),
    );
  } catch (error) {
    return failedCheck(name, "local", error);
  }

  const problems: string[] = [];

  for (const reference of references) {
    const action = declared[reference.extensionPointId].get(reference.action);
    const problem = referenceProblem(root, reference, action);

    if (problem) {
      problems.push(`${reference.configPath}: ${problem}`);
    }
  }

  if (problems.length === 0) {
    return passedCheck(
      name,
      "local",
      `The ${references.length} runtime action(s) app.commerce.config references exist.`,
    );
  }

  const hasWebhookActions = references.some((ref) =>
    ref.configPath.startsWith("webhooks"),
  );
  const remediation =
    "Declare each action in the ext.config.yaml of its extension point, and write its file.";

  return problemCheck(
    name,
    "local",
    "fail",
    `app.commerce.config references runtime actions that don't work:\n${formatTree(problems)}`,
    {
      remediation: hasWebhookActions
        ? `${remediation} Webhook actions must be web actions.`
        : remediation,
    },
  );
}

async function encryptionKeyCheck(root: string, needed: boolean) {
  const name = "encryption-key";

  if (!needed) {
    return passedCheck(
      name,
      "local",
      "No config field is a password, so no encryption key is needed.",
    );
  }

  try {
    await requireValidEncryptionKey(root, loadLibConfig(root));
  } catch (error) {
    return {
      ...failedCheck(name, "local", error),
      fixable: toCommandError(error).code === "encryption-key-not-set",
    } satisfies Check;
  }

  return passedCheck(
    name,
    "local",
    `${ENCRYPTION_KEY_ENV_VAR}, which the actions with password fields read, is valid.`,
  );
}

function webpackCheck(webpack: WebpackTypeScript, synced: boolean) {
  if (webpack.status === "not-needed") {
    return passedCheck(
      "webpack",
      "local",
      "The actions are JavaScript, so webpack needs no TypeScript rule.",
    );
  }

  if (webpack.status === "missing") {
    return problemCheck(
      "webpack",
      "local",
      "warn",
      `${webpack.path} has no rule that compiles TypeScript actions that the plugin can find.`,
      {
        remediation: `Make sure it compiles .ts files, as this config does:\n${TYPESCRIPT_WEBPACK_CONFIG}`,
      },
    );
  }

  // Without a sync, `created` means the sync would create the config.
  if (webpack.status === "created" && !synced) {
    return problemCheck(
      "webpack",
      "local",
      "fail",
      `The project has no webpack config that compiles TypeScript actions. Sync creates ${webpack.path}.`,
      { fixable: true },
    );
  }

  return passedCheck(
    "webpack",
    "local",
    `${webpack.path} compiles TypeScript actions.`,
  );
}

/**
 * The checks of the project's files that a sync can't fix: the runtime actions the user writes,
 * the encryption key and the webpack rule for TypeScript actions.
 *
 * @param root - The project root.
 * @param options.description - What the project needs, from its lib-app.
 * @param options.scope - The extension point whose action references to check.
 * @param options.synced - Whether a sync just wrote the files, so what it wrote is in place.
 * @param options.webpack - How the webpack build compiles TypeScript actions.
 */
export async function projectChecks(
  root: string,
  options: {
    description: ProjectDescription;
    scope?: string;
    synced: boolean;
    webpack: WebpackTypeScript;
  },
) {
  const { description, scope } = options;
  const references = description.actionReferences.filter(
    (reference) => scope === undefined || reference.extensionPointId === scope,
  );

  return [
    await actionReferencesCheck(root, references),
    await encryptionKeyCheck(root, description.after.encryptionKey),
    webpackCheck(options.webpack, options.synced),
  ];
}

/** The local checks of `aio commerce app doctor`: whether sync would change a file, and the {@link projectChecks}. */
export async function localChecks(root: string) {
  let description: ProjectDescription;
  try {
    description = await describeProject(root);
  } catch (error) {
    return [
      failedCheck("lib-app", "local", error),
      ...LOCAL_CHECKS.map((name) => skippedCheck(name, "local")),
    ];
  }

  const files = new ProjectFiles(root);
  let reconciliation: Reconciliation;
  try {
    reconciliation = await reconcileProject(files, description, {
      packageManager: await detectPackageManager(root),
    });
  } catch (error) {
    return [
      failedCheck("drift", "local", error),
      await actionReferencesCheck(root, description.actionReferences),
      await encryptionKeyCheck(root, description.after.encryptionKey),
      skippedCheck("webpack", "local"),
    ];
  }

  return [
    driftCheck(files.changes()),
    ...(await projectChecks(root, {
      description,
      synced: false,
      webpack: reconciliation.webpack,
    })),
  ];
}
