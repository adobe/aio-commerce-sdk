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
import type { DeclaredRuntimeAction } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import type { Output } from "#output/streams";
import type { FileChange } from "#project/files";
import type { WebpackTypeScript } from "#sync/webpack";

export type CheckStatus = "fail" | "pass" | "skip" | "warn";

/** One check of a diagnosis. `remediation` says what to do when it did not pass. */
export type Check = {
  message: string;
  name: string;
  remediation?: string;
  scope: "live" | "local";
  status: CheckStatus;
};

const SYNC_COMMAND = "aio commerce app sync";

const REPORTERS = {
  fail: "error",
  pass: "success",
  skip: "info",
  warn: "warn",
} as const satisfies Record<CheckStatus, keyof Output["log"]>;

/** Prints each check for people on `log`. */
export function reportChecks(checks: Check[], log: Output["log"]) {
  const messages = checks.map((check) =>
    [`${check.name}: ${check.message}`, check.remediation]
      .filter(Boolean)
      .join("\n"),
  );

  for (const [index, check] of checks.entries()) {
    const previous = messages[index - 1];
    const tight =
      previous !== undefined &&
      !previous.includes("\n") &&
      !messages[index].includes("\n");

    const print = log[REPORTERS[check.status]];

    (tight ? print.tight : print)(messages[index]);
  }
}

/** A failed check, with the error's message and hint. */
export function failedCheck(
  name: string,
  scope: Check["scope"],
  error: unknown,
) {
  const { hint, message } = toCommandError(error);

  return {
    message,
    name,
    remediation: hint,
    scope,
    status: "fail",
  } satisfies Check;
}

/** A check that didn't run because an earlier one failed. */
export function skippedCheck(name: string, scope: Check["scope"]) {
  return {
    message: "Skipped because an earlier check failed.",
    name,
    scope,
    status: "skip",
  } satisfies Check;
}

function driftCheck(changes: FileChange[]) {
  const paths = changes.flatMap((change) =>
    changesMeaning(change) ? [change.path] : [],
  );

  if (paths.length === 0) {
    return {
      message: "The project's files match what app.commerce.config needs.",
      name: "drift",
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  return {
    message: `Sync would change ${paths.length} file(s):\n${formatTree(paths)}`,
    name: "drift",
    remediation: `Run \`${SYNC_COMMAND}\`.`,
    scope: "local",
    status: "fail",
  } satisfies Check;
}

const WEB_ACTION_SECTION = "webhooks";

function referenceProblem(
  root: string,
  reference: ActionReference,
  declared: Map<string, DeclaredRuntimeAction>,
) {
  const action = declared.get(reference.action);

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
    return {
      message: "app.commerce.config references no runtime actions.",
      name,
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  const ids = [...new Set(references.map((ref) => ref.extensionPointId))];
  let declared: Map<string, Map<string, DeclaredRuntimeAction>>;

  try {
    const lists = await Promise.all(
      ids.map(async (id) => await listExtensionRuntimeActions(root, id)),
    );

    declared = new Map(ids.map((id, index) => [id, lists[index]]));
  } catch (error) {
    return failedCheck(name, "local", error);
  }

  const problems = references.flatMap((reference) => {
    const problem = referenceProblem(
      root,
      reference,
      declared.get(reference.extensionPointId) ??
        new Map<string, DeclaredRuntimeAction>(),
    );

    return problem ? [`${reference.configPath}: ${problem}`] : [];
  });

  if (problems.length === 0) {
    return {
      message: `The ${references.length} runtime action(s) app.commerce.config references exist.`,
      name,
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  return {
    message: `app.commerce.config references runtime actions that don't work:\n${formatTree(problems)}`,
    name,
    remediation: `Declare each action in the ext.config.yaml of its extension point, and write its file.${references.some((ref) => ref.configPath.startsWith(WEB_ACTION_SECTION)) ? " Webhook actions must be web actions." : ""}`,
    scope: "local",
    status: "fail",
  } satisfies Check;
}

async function encryptionKeyCheck(root: string, needed: boolean) {
  const name = "encryption-key";

  if (!needed) {
    return {
      message: "No config field is a password, so no encryption key is needed.",
      name,
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  try {
    await requireValidEncryptionKey(root, loadLibConfig(root));
  } catch (error) {
    return failedCheck(name, "local", error);
  }

  return {
    message: `${ENCRYPTION_KEY_ENV_VAR}, which the actions with password fields read, is valid.`,
    name,
    scope: "local",
    status: "pass",
  } satisfies Check;
}

function webpackCheck(webpack: WebpackTypeScript, synced: boolean) {
  const check = { name: "webpack", scope: "local" } as const;

  const compiles = (path: string) =>
    ({
      ...check,
      message: `${path} compiles TypeScript actions.`,
      status: "pass",
    }) satisfies Check;

  switch (webpack.status) {
    case "not-needed": {
      return {
        ...check,
        message:
          "The actions are JavaScript, so webpack needs no TypeScript rule.",
        status: "pass",
      } satisfies Check;
    }

    case "present": {
      return compiles(webpack.path);
    }

    case "manual": {
      return {
        ...check,
        message: `${webpack.path} doesn't export an object literal, so sync can't check or add the rule that compiles TypeScript actions.`,
        remediation: `Make sure it compiles .ts files, as this config does:\n${TYPESCRIPT_WEBPACK_CONFIG}`,
        status: "warn",
      } satisfies Check;
    }

    case "created": {
      return synced
        ? compiles(webpack.path)
        : ({
            ...check,
            message:
              "The project has no webpack config that compiles TypeScript actions.",
            remediation: `Run \`${SYNC_COMMAND}\` to create ${webpack.path}.`,
            status: "fail",
          } satisfies Check);
    }

    default: {
      return synced
        ? compiles(webpack.path)
        : ({
            ...check,
            message: `${webpack.path} has no rule that compiles TypeScript actions.`,
            remediation: `Run \`${SYNC_COMMAND}\` to add it.`,
            status: "fail",
          } satisfies Check);
    }
  }
}

/**
 * The checks of the project's files that a sync can't fix: the runtime actions the user writes,
 * the encryption key and the webpack rule for TypeScript actions.
 *
 * @param options.scope - The extension point whose action references to check.
 * @param options.synced - Whether a sync just wrote the files, so what it wrote is in place.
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

const LOCAL_CHECKS = [
  "drift",
  "action-references",
  "encryption-key",
  "webpack",
];

/** The local checks of `aio commerce app doctor`: whether sync would change a file, and the {@link projectChecks}. */
export async function localChecks(root: string) {
  let description: ProjectDescription;

  try {
    ({ description } = await describeProject(root));
  } catch (error) {
    return [
      failedCheck("lib-app", "local", error),
      ...LOCAL_CHECKS.map((name) => skippedCheck(name, "local")),
    ];
  }

  const files = new ProjectFiles(root);
  let webpack: WebpackTypeScript;

  try {
    ({ webpack } = await reconcileProject(files, description, {
      packageManager: await detectPackageManager(root),
    }));
  } catch (error) {
    const [references, key] = await projectChecks(root, {
      description,
      synced: false,
      webpack: { status: "not-needed" },
    });

    return [
      failedCheck("drift", "local", error),
      references,
      key,
      skippedCheck("webpack", "local"),
    ];
  }

  return [
    driftCheck(files.changes()),
    ...(await projectChecks(root, { description, synced: false, webpack })),
  ];
}
