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

import { CommandError } from "@adobe/aio-cli-lib-commerce";

import { createFailedCheck, createSkippedChecks } from "#lib/checks/common";
import { checkDrift } from "#lib/checks/drift";
import { checkActionReferences } from "#lib/checks/references";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#lib/encryption";
import { describeProject } from "#lib/project";
import { reconcileProject } from "#lib/sync/reconcile";
import { describeMissingTypeScriptRule } from "#lib/sync/webpack";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";
import type { Check } from "#lib/checks/common";
import type { WebpackTypeScript } from "#lib/sync/webpack";

/**
 * The `encryption-key` check: the key is valid when a config field is a password.
 *
 * @param root - The project root.
 * @param needed - Whether a config field is a password.
 */
async function encryptionKeyCheck(root: string, needed: boolean) {
  if (!needed) {
    return {
      fixable: false,
      message: "No config field is a password, so no encryption key is needed.",
      name: "encryption-key",
      scope: "local",
      status: "passed",
    } satisfies Check;
  }

  try {
    await requireValidEncryptionKey(root);
  } catch (error) {
    return {
      ...createFailedCheck("local", "encryption-key", error),
      fixable:
        error instanceof CommandError &&
        error.code === "encryption-key-not-set",
    };
  }

  return {
    fixable: false,
    message: `${ENCRYPTION_KEY_ENV_VAR}, which the actions with password fields read, is valid.`,
    name: "encryption-key",
    scope: "local",
    status: "passed",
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
      status: "passed",
    } satisfies Check;
  }

  if (webpack.status === "missing") {
    const { message, remediation } = describeMissingTypeScriptRule(
      webpack.path,
    );
    return {
      fixable: false,
      message,
      name: "webpack",
      remediation,
      scope: "local",
      status: "warning",
    } satisfies Check;
  }

  if (webpack.status === "created") {
    return {
      fixable: true,
      message: `The project has no webpack config that compiles TypeScript actions. Sync creates ${webpack.path}.`,
      name: "webpack",
      scope: "local",
      status: "failed",
    } satisfies Check;
  }

  return {
    fixable: false,
    message: `${webpack.path} compiles TypeScript actions.`,
    name: "webpack",
    scope: "local",
    status: "passed",
  } satisfies Check;
}

/**
 * Runs the local checks in order. A check that can't run is a `skip`. Never throws.
 *
 * @param root - The project root.
 */
export async function runLocalChecks(root: string) {
  let description: ProjectDescription;
  try {
    description = await describeProject(root);
  } catch (error) {
    return [
      createFailedCheck("local", "lib-app", error),
      ...createSkippedChecks("local", [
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
    drift = await checkDrift(reconciliation.files, reconciliation.changes);
    webpack = webpackCheck(reconciliation.webpack);
  } catch (error) {
    drift = createFailedCheck("local", "drift", error);
    [webpack] = createSkippedChecks("local", ["webpack"]);
  }

  return [
    drift,
    await checkActionReferences(root, description.actionReferences),
    await encryptionKeyCheck(root, description.after.encryptionKey),
    webpack,
  ];
}
