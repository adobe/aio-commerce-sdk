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
import { assertSameInstance, isSameInstance } from "#lib/aio/instance";
import { NOT_ASSOCIATED_MESSAGE, readAssociation } from "#lib/cams";
import { createFailedCheck, createSkippedChecks } from "#lib/checks/common";
import { NOT_INSTALLED } from "#lib/lifecycle/refusals";
import { OPERATIONS } from "#lib/lifecycle/run";

import type { Extension, ExtensionStatus } from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#lib/aio/config";
import type { ResolvedInstance } from "#lib/aio/instance";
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

const INSTALL = OPERATIONS.install.command.split(" ");
const UNINSTALL = OPERATIONS.uninstall.command.split(" ");
const UPGRADE = OPERATIONS.upgrade.command.split(" ");
const ASSOCIATE = {
  command: ["aio", "commerce", "app", "associate"],
  label: "Associate it",
};

/** How the lifecycle check reports an app that is not installed. */
const NOT_INSTALLED_STATE = {
  message: NOT_INSTALLED,
  next: [{ command: INSTALL, label: "Install it" }],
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
  Pick<Check, "message" | "next" | "status">
> = {
  ASSOCIATED: NOT_INSTALLED_STATE,
  INSTALLED: INSTALLED_STATE,
  INSTALLING: {
    message: "An installation is in progress.",
    next: [{ command: [...INSTALL, "status", "--follow"], label: "Follow it" }],
    status: "warning",
  },
  PARTIALLY_INSTALLED: {
    message: "The last installation or uninstallation failed.",
    next: [
      { command: INSTALL, label: "Install it again" },
      { command: UNINSTALL, label: "Uninstall it" },
    ],
    status: "failed",
  },
  UNASSOCIATED: {
    message: "The association was removed.",
    next: [ASSOCIATE],
    status: "failed",
  },
  UNINSTALLED: NOT_INSTALLED_STATE,
  UNINSTALLING: {
    message: "An uninstallation is in progress.",
    next: [
      { command: [...UNINSTALL, "status", "--follow"], label: "Follow it" },
    ],
    status: "warning",
  },
  UPGRADE_AVAILABLE: {
    message: "The app is installed, and an upgrade is available.",
    next: [
      { command: [...UPGRADE, "preview"], label: "Review the upgrade" },
      { command: UPGRADE, label: "Upgrade it" },
    ],
    status: "warning",
  },
  UPGRADE_FAILED: {
    message: "The last upgrade failed.",
    next: [{ command: UPGRADE, label: "Upgrade it again" }],
    status: "failed",
  },
  UPGRADE_SUCCEEDED: INSTALLED_STATE,
  UPGRADING: {
    message: "An upgrade is in progress.",
    next: [{ command: [...UPGRADE, "status", "--follow"], label: "Follow it" }],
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

  const { message, next, status } = LIFECYCLE[currentStatus];
  return {
    fixable: false,
    message: `${message} Version ${currentVersion}.`,
    name: "lifecycle",
    next,
    scope: "live",
    status,
  } satisfies Check;
}

/**
 * The `association` check: the workspace is associated with the instance `--instance` names, when
 * given.
 */
function associationCheck(
  association: Association,
  instance?: ResolvedInstance | null,
) {
  try {
    if (instance) {
      assertSameInstance(association.instance, instance);
    }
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
 * The `aio-instance` check: the project's `.aio` records the instance the workspace is associated
 * with. `aio commerce app sync` fixes it.
 */
async function savedInstanceCheck(
  association: Association,
  readSaved: () => Promise<ResolvedInstance | null>,
) {
  let saved: ResolvedInstance | null;
  try {
    saved = await readSaved();
  } catch (error) {
    return createFailedCheck("live", "aio-instance", error);
  }

  const { baseUrl } = association.instance;

  if (
    saved?.source === "local" &&
    isSameInstance(association.instance, saved.baseUrl)
  ) {
    return {
      fixable: false,
      message: `.aio records ${baseUrl}.`,
      name: "aio-instance",
      scope: "live",
      status: "passed",
    } satisfies Check;
  }

  const recorded =
    saved?.source === "local"
      ? `records ${saved.baseUrl}`
      : "records no instance";

  return {
    fixable: true,
    message: `.aio ${recorded}, but the workspace is associated with ${baseUrl}.`,
    name: "aio-instance",
    scope: "live",
    status: "failed",
  } satisfies Check;
}

/**
 * Runs the live checks in order: a workspace is selected, aio is logged in, the workspace is
 * associated, with `instance` when given, the project's `.aio` records the associated instance,
 * and the app is installed. A check that fails skips the ones after it, but a mismatched
 * `instance` or `.aio` still reads the lifecycle. Never throws.
 *
 * @param getToken - Reads the user's access token.
 * @param readSaved - Reads the instance the project's `.aio` or the saved default selects.
 * @param instance - The instance that `--instance` names, which the association must match.
 */
export async function runLiveChecks(
  getToken: () => Promise<string>,
  readSaved: () => Promise<ResolvedInstance | null>,
  instance?: ResolvedInstance | null,
) {
  const checks: Check[] = [];
  let workspace: Workspace;
  try {
    workspace = readWorkspace();
  } catch (error) {
    checks.push(
      createFailedCheck("live", "workspace", error),
      ...createSkippedChecks("live", [
        "login",
        "association",
        "aio-instance",
        "lifecycle",
      ]),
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
      ...createSkippedChecks("live", [
        "association",
        "aio-instance",
        "lifecycle",
      ]),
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
      ...createSkippedChecks("live", ["aio-instance", "lifecycle"]),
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
        next: [ASSOCIATE],
        scope: "live",
        status: "failed",
      },
      ...createSkippedChecks("live", ["aio-instance", "lifecycle"]),
    );

    return { cams: { kind: "not-associated" }, checks } satisfies LiveDiagnosis;
  }

  checks.push(
    associationCheck(association, instance),
    await savedInstanceCheck(association, readSaved),
  );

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
