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

import { createTokenReader } from "#aio/auth";
import { readWorkspace } from "#aio/config";
import { instanceMismatch } from "#aio/instance";
import {
  ASSOCIATE_HINT,
  findAssociation,
  NOT_ASSOCIATED_MESSAGE,
} from "#cams/association";
import { INSTALL_HINT } from "#cams/lifecycle";
import {
  failedCheck,
  passedCheck,
  problemCheck,
  skippedCheck,
} from "#diagnostics/checks";

import type { Extension, ExtensionStatus } from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#aio/config";
import type { Association } from "#cams/association";
import type { Check } from "#diagnostics/checks";

/** How `doctor` reports each status of the app's extension. */
const LIFECYCLE_CHECKS: Record<
  ExtensionStatus,
  Pick<Check, "message" | "remediation" | "status">
> = {
  ASSOCIATED: {
    message: "The app is not installed.",
    remediation: INSTALL_HINT,
    status: "warn",
  },
  INSTALLED: { message: "The app is installed.", status: "pass" },
  INSTALLING: {
    message: "An installation is in progress.",
    remediation: "Run `aio commerce app install status --follow`.",
    status: "warn",
  },
  PARTIALLY_INSTALLED: {
    message: "The last installation or uninstallation failed.",
    remediation:
      "Run `aio commerce app install` or `aio commerce app unassociate` to try again.",
    status: "fail",
  },
  UNASSOCIATED: {
    message: "The association was removed.",
    remediation: ASSOCIATE_HINT,
    status: "fail",
  },
  UNINSTALLED: {
    message: "The app is not installed.",
    remediation: INSTALL_HINT,
    status: "warn",
  },
  UNINSTALLING: {
    message: "An uninstallation is in progress.",
    remediation: "Run `aio commerce app unassociate status --follow`.",
    status: "warn",
  },
  UPGRADE_AVAILABLE: {
    message: "The app is installed, and an upgrade is available.",
    remediation:
      "Run `aio commerce app upgrade preview`, then `aio commerce app upgrade`.",
    status: "warn",
  },
  UPGRADE_FAILED: {
    message: "The last upgrade failed.",
    remediation: "Run `aio commerce app upgrade` to try again.",
    status: "fail",
  },
  UPGRADE_SUCCEEDED: { message: "The app is installed.", status: "pass" },
  UPGRADING: {
    message: "An upgrade is in progress.",
    remediation: "Run `aio commerce app upgrade status --follow`.",
    status: "warn",
  },
};

function lifecycleCheck(extension: Extension) {
  const status = extension.currentStatus;

  if (!status) {
    return problemCheck(
      "lifecycle",
      "live",
      "warn",
      "The Commerce App Management Service reports no status.",
    );
  }

  const check = LIFECYCLE_CHECKS[status];
  return {
    ...check,
    fixable: false,
    message: `${check.message} Version ${extension.currentVersion}.`,
    name: "lifecycle",
    scope: "live",
  } satisfies Check;
}

/** The live checks of `aio commerce app doctor`, in the order it runs them. */
const LIVE_CHECKS = ["workspace", "login", "association", "lifecycle"];

/** The live checks, with what they read from CAMS. */
export type LiveDiagnosis = {
  checks: Check[];

  /** The association and its extension, or the error that kept a check from reading them. */
  cams:
    | { kind: "associated"; association: Association; extension: Extension }
    | { kind: "not-associated" }
    | { kind: "unreadable"; error: unknown };
};

/**
 * The checks that ran, followed by the live checks after them, skipped.
 *
 * @param checks - The checks that ran, in the order of {@link LIVE_CHECKS}.
 */
function withSkippedRest(checks: Check[]) {
  return [
    ...checks,
    ...LIVE_CHECKS.slice(checks.length).map((name) =>
      skippedCheck(name, "live"),
    ),
  ];
}

function associationCheck(association: Association, instanceFlag?: URL) {
  const mismatch = instanceMismatch(association.instance, instanceFlag);

  if (mismatch) {
    return problemCheck("association", "live", "fail", mismatch.message, {
      remediation: mismatch.hint,
    });
  }

  const { baseUrl, env } = association.instance;
  return passedCheck(
    "association",
    "live",
    `Associated with ${baseUrl} (${env}).`,
  );
}

/**
 * The live checks of `aio commerce app doctor`: a workspace is selected, aio is logged in, the
 * workspace is associated, with `instanceFlag` when given, and the app is installed. A check
 * that fails skips the ones after it.
 *
 * @param instanceFlag - The instance that `--instance` names, which the association must match.
 */
export async function diagnoseLive(instanceFlag?: URL) {
  let workspace: Workspace;
  try {
    workspace = readWorkspace();
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: withSkippedRest([failedCheck("workspace", "live", error)]),
    } satisfies LiveDiagnosis;
  }

  const checks: Check[] = [
    passedCheck(
      "workspace",
      "live",
      `Workspace ${workspace.workspaceName ?? workspace.workspaceId} of project ${workspace.projectId}.`,
    ),
  ];

  const getToken = createTokenReader();
  try {
    await getToken();
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: withSkippedRest([...checks, failedCheck("login", "live", error)]),
    } satisfies LiveDiagnosis;
  }

  checks.push(passedCheck("login", "live", "aio is logged in."));

  let association: Association | null;
  try {
    association = await findAssociation(workspace, getToken);
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: withSkippedRest([
        ...checks,
        failedCheck("association", "live", error),
      ]),
    } satisfies LiveDiagnosis;
  }

  if (!association) {
    return {
      cams: { kind: "not-associated" },
      checks: withSkippedRest([
        ...checks,
        problemCheck("association", "live", "fail", NOT_ASSOCIATED_MESSAGE, {
          remediation: ASSOCIATE_HINT,
        }),
      ]),
    } satisfies LiveDiagnosis;
  }

  checks.push(associationCheck(association, instanceFlag));

  try {
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    return {
      cams: { association, extension, kind: "associated" },
      checks: [...checks, lifecycleCheck(extension)],
    } satisfies LiveDiagnosis;
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: [
        ...checks,
        failedCheck("lifecycle", "live", error, association.instance.env),
      ],
    } satisfies LiveDiagnosis;
  }
}
