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

import { formatTree } from "@aio-cli-plugin-commerce/common/output/style";
import { listExtensionRuntimeActions } from "@aio-commerce-sdk/scripting-utils/aio/app-config";

import { createFailedCheck } from "#lib/checks/common";

import type { ActionReference } from "@adobe/aio-commerce-lib-app/project";
import type { DeclaredRuntimeAction } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import type { Check } from "#lib/checks/common";

/** Why a referenced runtime action doesn't work, or `undefined` when it does. */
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

/**
 * Runs the `action-references` check: every runtime action the app config references is declared,
 * exists, and is a web action where it must be.
 *
 * @param root - The project root.
 * @param references - The runtime actions the app config references.
 */
export async function checkActionReferences(
  root: string,
  references: ActionReference[],
) {
  if (references.length === 0) {
    return {
      fixable: false,
      message: "app.commerce.config references no runtime actions.",
      name: "action-references",
      scope: "local",
      status: "pass",
    } satisfies Check;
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
    return createFailedCheck("local", "action-references", error);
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
    return {
      fixable: false,
      message: `The ${references.length} runtime action(s) app.commerce.config references exist.`,
      name: "action-references",
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  const hasWebhookActions = references.some((ref) =>
    ref.configPath.startsWith("webhooks"),
  );
  const remediation =
    "Declare each action in the ext.config.yaml of its extension point, and write its file.";

  return {
    fixable: false,
    message: `app.commerce.config references runtime actions that don't work:\n${formatTree(problems)}`,
    name: "action-references",
    remediation: hasWebhookActions
      ? `${remediation} Webhook actions must be web actions.`
      : remediation,
    scope: "local",
    status: "fail",
  } satisfies Check;
}
