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

import { readWorkspace } from "#lib/aio/config";
import { assertSameInstance } from "#lib/aio/instance";
import {
  ASSOCIATE_HINT,
  NOT_ASSOCIATED_MESSAGE,
  readAssociation,
} from "#lib/cams";
import { createFailedCheck, createSkippedChecks } from "#lib/checks/common";
import { INSTALL_HINT, NOT_INSTALLED } from "#lib/lifecycle/refusals";
import { OPERATIONS } from "#lib/lifecycle/run";

import type { Extension, ExtensionStatus } from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#lib/aio/config";
import type { Association } from "#lib/cams";
import type { Check } from "#lib/checks/common";

/** The live checks, with what they read from CAMS. */
export type LiveDiagnosis = {
  checks: Check[];

  /** The association and its extension, or the error that kept a check from reading them. */
  cams:
    | { kind: "associated"; association: Association; extension: Extension }
    | { kind: "not-associated" }
    | { kind: "unreadable"; error: unknown };
};

const { install, uninstall, upgrade } = OPERATIONS;

/** How the lifecycle check reports an app that is not installed. */
const NOT_INSTALLED_STATE = {
  message: NOT_INSTALLED,
  remediation: INSTALL_HINT,
  status: "warning",
} as const;
/** How the lifecycle check reports an installed app. */
const INSTALLED_STATE = {
  message: "The app is installed.",
  status: "passed",
} as const;

/** How the lifecycle check reports each status of the app's extension. */
const LIFECYCLE: Record<
  ExtensionStatus,
  { message: string; remediation?: string; status: Check["status"] }
> = {
  ASSOCIATED: NOT_INSTALLED_STATE,
  INSTALLED: INSTALLED_STATE,
  INSTALLING: {
    message: "An installation is in progress.",
    remediation: `Run \`${install.command} status --follow\`.`,
    status: "warning",
  },
  PARTIALLY_INSTALLED: {
    message: "The last installation or uninstallation failed.",
    remediation: `Run \`${install.command}\` or \`${uninstall.command}\` to try again.`,
    status: "failed",
  },
  UNASSOCIATED: {
    message: "The association was removed.",
    remediation: ASSOCIATE_HINT,
    status: "failed",
  },
  UNINSTALLED: NOT_INSTALLED_STATE,
  UNINSTALLING: {
    message: "An uninstallation is in progress.",
    remediation: `Run \`${uninstall.command} status --follow\`.`,
    status: "warning",
  },
  UPGRADE_AVAILABLE: {
    message: "The app is installed, and an upgrade is available.",
    remediation: `Run \`${upgrade.command} preview\`, then \`${upgrade.command}\`.`,
    status: "warning",
  },
  UPGRADE_FAILED: {
    message: "The last upgrade failed.",
    remediation: `Run \`${upgrade.command}\` to try again.`,
    status: "failed",
  },
  UPGRADE_SUCCEEDED: INSTALLED_STATE,
  UPGRADING: {
    message: "An upgrade is in progress.",
    remediation: `Run \`${upgrade.command} status --follow\`.`,
    status: "warning",
  },
};

/** The `lifecycle` check: how the app's extension stands, from its status. */
function lifecycleCheck({ currentStatus, currentVersion }: Extension) {
  if (!currentStatus) {
    return {
      fixable: false,
      message: "The Commerce App Management Service reports no status.",
      name: "lifecycle",
      scope: "live",
      status: "warning",
    } satisfies Check;
  }

  const { message, remediation, status } = LIFECYCLE[currentStatus];
  return {
    fixable: false,
    message: `${message} Version ${currentVersion}.`,
    name: "lifecycle",
    remediation,
    scope: "live",
    status,
  } satisfies Check;
}

/**
 * The `association` check: the workspace is associated with the instance `--instance` names, when
 * given.
 */
function associationCheck(association: Association, instance?: URL) {
  try {
    assertSameInstance(association.instance, instance);
  } catch (error) {
    return createFailedCheck("live", "association", error);
  }

  const { baseUrl, env } = association.instance;
  return {
    fixable: false,
    message: `Associated with ${baseUrl} (${env}).`,
    name: "association",
    scope: "live",
    status: "passed",
  } satisfies Check;
}

/**
 * Runs the live checks in order: a workspace is selected, aio is logged in, the workspace is
 * associated, with `instance` when given, and the app is installed. A check that fails skips the
 * ones after it, but a mismatched `instance` still reads the lifecycle. Never throws.
 *
 * @param getToken - Reads the user's access token.
 * @param instance - The instance that `--instance` names, which the association must match.
 */
export async function runLiveChecks(
  getToken: () => Promise<string>,
  instance?: URL,
) {
  const checks: Check[] = [];
  let workspace: Workspace;
  try {
    workspace = readWorkspace();
  } catch (error) {
    checks.push(
      createFailedCheck("live", "workspace", error),
      ...createSkippedChecks("live", ["login", "association", "lifecycle"]),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    } satisfies LiveDiagnosis;
  }

  checks.push({
    fixable: false,
    message: `Workspace ${workspace.workspaceName ?? workspace.workspaceId} of project ${workspace.projectId}.`,
    name: "workspace",
    scope: "live",
    status: "passed",
  });

  try {
    await getToken();
  } catch (error) {
    checks.push(
      createFailedCheck("live", "login", error),
      ...createSkippedChecks("live", ["association", "lifecycle"]),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    } satisfies LiveDiagnosis;
  }

  checks.push({
    fixable: false,
    message: "aio is logged in.",
    name: "login",
    scope: "live",
    status: "passed",
  });

  let association: Association | null;
  try {
    association = await readAssociation(getToken);
  } catch (error) {
    checks.push(
      createFailedCheck("live", "association", error),
      ...createSkippedChecks("live", ["lifecycle"]),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    } satisfies LiveDiagnosis;
  }

  if (!association) {
    checks.push(
      {
        fixable: false,
        message: NOT_ASSOCIATED_MESSAGE,
        name: "association",
        remediation: ASSOCIATE_HINT,
        scope: "live",
        status: "failed",
      },
      ...createSkippedChecks("live", ["lifecycle"]),
    );

    return { cams: { kind: "not-associated" }, checks } satisfies LiveDiagnosis;
  }

  checks.push(associationCheck(association, instance));

  try {
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    checks.push(lifecycleCheck(extension));
    return {
      cams: { association, extension, kind: "associated" },
      checks,
    } satisfies LiveDiagnosis;
  } catch (error) {
    checks.push(
      createFailedCheck("live", "lifecycle", error, association.instance.env),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    } satisfies LiveDiagnosis;
  }
}
