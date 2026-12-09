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

import { emphasize } from "@adobe/aio-cli-lib-commerce/output";

import { formatWorkspace, readWorkspace } from "#lib/aio/config";
import {
  assertSameInstance,
  isSameInstance,
  nameInstance,
} from "#lib/aio/instance";
import { readAssociation } from "#lib/associations";
import { CAMS_NAME, NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import {
  createFailedCheck,
  createSkippedChecks,
  GROUPS,
  labelChecks,
  SYNC_FIX,
} from "#lib/checks/common";
import { NOT_INSTALLED } from "#lib/lifecycle/refusals";
import { OPERATIONS } from "#lib/lifecycle/run";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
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

/** Why the checks that need an association are skipped without one. */
const NO_ASSOCIATION = "the workspace has no association.";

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
      message: `The ${CAMS_NAME} reports no status.`,
      name: "lifecycle",
      status: "warning",
    } satisfies Check;
  }

  const { message, next, status } = LIFECYCLE[currentStatus];
  return {
    message: `${message} Version ${emphasize(currentVersion)}.`,
    name: "lifecycle",
    next,
    status,
  } satisfies Check;
}

/**
 * The `association` check: the workspace is associated with the instance `--instance` names, when
 * given.
 *
 * @param association - The workspace's association.
 * @param instance - The instance `--instance` names, if any.
 * @param saved - The instance `.aio` or the saved default selects, which may name the associated
 * instance.
 */
function associationCheck(
  association: Association,
  instance: ResolvedInstance | null | undefined,
  saved: ResolvedInstance | null,
) {
  try {
    if (instance) {
      assertSameInstance(association.instance, instance, association.appArgs);
    }
  } catch (error) {
    return createFailedCheck("association", error);
  }

  const { env } = association.instance;
  const name = nameInstance(association.instance, instance, saved);
  return {
    message: `Associated with ${env === "saas" ? "SaaS" : "PaaS"} instance ${name}.`,
    name: "association",
    status: "passed",
  } satisfies Check;
}

/**
 * The `aio-instance` check: the project's `.aio` records the instance the workspace is associated
 * with, and none when the workspace is not associated. `aio commerce app sync` fixes it.
 *
 * @param association - The workspace's association, or `null` when it has none.
 * @param saved - The instance `.aio` or the saved default selects, or the error reading it.
 * @param instance - The instance `--instance` names, if any, which may name the associated one.
 */
function savedInstanceCheck(
  association: Association | null,
  saved: ResolvedInstance | null | { error: unknown },
  instance?: ResolvedInstance | null,
) {
  if (saved !== null && "error" in saved) {
    return createFailedCheck("aio-instance", saved.error);
  }

  if (!association) {
    if (saved?.source !== "local") {
      return {
        message: NO_ASSOCIATION,
        name: "aio-instance",
        status: "skipped",
      } satisfies Check;
    }

    return {
      fix: SYNC_FIX,
      message: `.aio records ${nameInstance(saved, saved)}, but the workspace is not associated with a Commerce instance.`,
      name: "aio-instance",
      status: "failed",
    } satisfies Check;
  }

  const associated = nameInstance(association.instance, instance, saved);

  if (
    saved?.source === "local" &&
    isSameInstance(association.instance, saved.baseUrl)
  ) {
    return {
      message: `.aio records ${associated}.`,
      name: "aio-instance",
      status: "passed",
    } satisfies Check;
  }

  const recorded =
    saved?.source === "local"
      ? `records ${nameInstance(saved, saved)}`
      : "records no instance";

  return {
    fix: SYNC_FIX,
    message: `.aio ${recorded}, but the workspace is associated with ${associated}.`,
    name: "aio-instance",
    status: "failed",
  } satisfies Check;
}

/**
 * Reads the instance `.aio` or the saved default selects, keeping the error for the `aio-instance`
 * check.
 */
async function readSavedOrError(
  readSaved: () => Promise<ResolvedInstance | null>,
): Promise<ResolvedInstance | null | { error: unknown }> {
  try {
    return await readSaved();
  } catch (error) {
    return { error };
  }
}

/**
 * Runs the live checks in order: a workspace is selected, aio is logged in, the workspace is
 * associated, with `instance` when given, the project's `.aio` records the associated instance,
 * or none without an association, and the app is installed. A check that fails skips the ones
 * after it, but a missing association still checks `.aio`, and a mismatched `instance` or `.aio`
 * still reads the lifecycle. Never throws.
 *
 * @param getToken - Reads the user's access token.
 * @param readSaved - Reads the instance the project's `.aio` or the saved default selects.
 * @param diagnostics - The command's diagnostics, which log each request to CAMS.
 * @param instance - The instance that `--instance` names, which the association must match.
 */
export async function runLiveChecks(
  getToken: () => Promise<string>,
  readSaved: () => Promise<ResolvedInstance | null>,
  diagnostics: Diagnostics,
  instance?: ResolvedInstance | null,
) {
  const diagnosis = await diagnose(getToken, readSaved, diagnostics, instance);
  return {
    ...diagnosis,
    checks: labelChecks(GROUPS.live, diagnosis.checks),
  };
}

/** Runs the live checks of {@link runLiveChecks}, without their labels. */
async function diagnose(
  getToken: () => Promise<string>,
  readSaved: () => Promise<ResolvedInstance | null>,
  diagnostics: Diagnostics,
  instance?: ResolvedInstance | null,
): Promise<LiveDiagnosis> {
  const checks: Check[] = [];
  let workspace: Workspace;
  try {
    workspace = readWorkspace();
  } catch (error) {
    checks.push(
      createFailedCheck("workspace", error),
      ...createSkippedChecks([
        "login",
        "association",
        "aio-instance",
        "lifecycle",
      ]),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    };
  }

  checks.push({
    message: `Workspace ${formatWorkspace(workspace.workspaceId, workspace.workspaceName)}.`,
    name: "workspace",
    status: "passed",
  });

  let started = performance.now();
  try {
    await getToken();
  } catch (error) {
    checks.push(
      {
        ...createFailedCheck("login", error),
        durationMs: Math.round(performance.now() - started),
      },
      ...createSkippedChecks(["association", "aio-instance", "lifecycle"]),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    };
  }

  checks.push({
    durationMs: Math.round(performance.now() - started),
    message: "aio is logged in.",
    name: "login",
    status: "passed",
  });

  started = performance.now();
  let association: Association | null;
  try {
    association = await readAssociation(workspace, getToken, diagnostics);
  } catch (error) {
    checks.push(
      {
        ...createFailedCheck("association", error),
        durationMs: Math.round(performance.now() - started),
      },
      ...createSkippedChecks(["aio-instance", "lifecycle"]),
    );

    return {
      cams: { error, kind: "unreadable" },
      checks,
    };
  }

  if (!association) {
    checks.push(
      {
        durationMs: Math.round(performance.now() - started),
        message: NOT_ASSOCIATED_MESSAGE,
        name: "association",
        next: [ASSOCIATE],
        status: "warning",
      },
      savedInstanceCheck(null, await readSavedOrError(readSaved), instance),
      ...createSkippedChecks(["lifecycle"], NO_ASSOCIATION),
    );

    return { cams: { kind: "not-associated" }, checks };
  }

  const durationMs = Math.round(performance.now() - started);
  const saved = await readSavedOrError(readSaved);

  checks.push(
    {
      ...associationCheck(
        association,
        instance,
        saved !== null && "error" in saved ? null : saved,
      ),
      durationMs,
    },
    savedInstanceCheck(association, saved, instance),
  );

  started = performance.now();
  try {
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    checks.push({
      ...lifecycleCheck(extension),
      durationMs: Math.round(performance.now() - started),
    });
    return {
      cams: { association, extension, kind: "associated" },
      checks,
    };
  } catch (error) {
    checks.push({
      ...createFailedCheck("lifecycle", error, association.instance.env),
      durationMs: Math.round(performance.now() - started),
    });

    return {
      cams: { error, kind: "unreadable" },
      checks,
    };
  }
}
