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

import { failedCheck, SKIPPED, skippedChecks } from "#lib/checks/common";
import { driftCheck } from "#lib/checks/drift";
import { actionReferencesCheck } from "#lib/checks/references";
import { toCommandError } from "#lib/command";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#lib/encryption";
import { describeProject } from "#lib/project";
import { reconcileProject } from "#lib/sync/reconcile";
import { missingTypeScriptRule } from "#lib/sync/webpack";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";
import type { Check } from "#lib/checks/common";
import type { WebpackTypeScript } from "#lib/sync/webpack";

/**
 * The `encryption-key` check: the key is valid when a config field is a password.
 *
 * @param needed - Whether a config field is a password.
 */
async function encryptionKeyCheck(root: string, needed: boolean) {
  if (!needed) {
    return {
      fixable: false,
      message: "No config field is a password, so no encryption key is needed.",
      name: "encryption-key",
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  try {
    await requireValidEncryptionKey(root);
  } catch (error) {
    const { code, hint, message } = toCommandError(error);
    return {
      fixable: code === "encryption-key-not-set",
      message,
      name: "encryption-key",
      remediation: hint,
      scope: "local",
      status: "fail",
    } satisfies Check;
  }

  return {
    fixable: false,
    message: `${ENCRYPTION_KEY_ENV_VAR}, which the actions with password fields read, is valid.`,
    name: "encryption-key",
    scope: "local",
    status: "pass",
  } satisfies Check;
}

/**
 * The `webpack` check: App Builder's webpack build compiles TypeScript actions, when the actions
 * are TypeScript.
 */
function webpackCheck(webpack: WebpackTypeScript) {
  if (webpack.status === "not-needed") {
    return {
      fixable: false,
      message:
        "The actions are JavaScript, so webpack needs no TypeScript rule.",
      name: "webpack",
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  if (webpack.status === "missing") {
    const { message, remediation } = missingTypeScriptRule(webpack.path);
    return {
      fixable: false,
      message,
      name: "webpack",
      remediation,
      scope: "local",
      status: "warn",
    } satisfies Check;
  }

  if (webpack.status === "created") {
    return {
      fixable: true,
      message: `The project has no webpack config that compiles TypeScript actions. Sync creates ${webpack.path}.`,
      name: "webpack",
      scope: "local",
      status: "fail",
    } satisfies Check;
  }

  return {
    fixable: false,
    message: `${webpack.path} compiles TypeScript actions.`,
    name: "webpack",
    scope: "local",
    status: "pass",
  } satisfies Check;
}

/**
 * The problem that sync can't fix in a project it just wrote: runtime actions that
 * app.commerce.config references and that don't work. Never throws.
 *
 * @param description - What the project needs, from its lib-app.
 * @param scope - The extension point whose action references to check, as a hook runs it.
 * @returns The failed check, or `undefined` when the actions work.
 */
export async function problemAfterSync(
  root: string,
  description: ProjectDescription,
  scope?: string,
) {
  const references = description.actionReferences.filter(
    (reference) => scope === undefined || reference.extensionPointId === scope,
  );

  const check = await actionReferencesCheck(root, references);
  return check.status === "pass" ? undefined : check;
}

/** The local checks of `aio commerce app doctor`, in order. A check that can't run is a `skip`. Never throws. */
export async function localChecks(root: string) {
  let description: ProjectDescription;
  try {
    description = await describeProject(root);
  } catch (error) {
    return [
      failedCheck("local", "lib-app", error),
      ...skippedChecks("local", [
        "drift",
        "action-references",
        "encryption-key",
        "webpack",
      ]),
    ];
  }

  let drift: Check;
  let webpack: Check;
  try {
    const reconciliation = await reconcileProject(root, description);
    drift = driftCheck(reconciliation.changes);
    webpack = webpackCheck(reconciliation.webpack);
  } catch (error) {
    drift = failedCheck("local", "drift", error);
    webpack = {
      fixable: false,
      message: SKIPPED,
      name: "webpack",
      scope: "local",
      status: "skip",
    } satisfies Check;
  }

  return [
    drift,
    await actionReferencesCheck(root, description.actionReferences),
    await encryptionKeyCheck(root, description.after.encryptionKey),
    webpack,
  ];
}
