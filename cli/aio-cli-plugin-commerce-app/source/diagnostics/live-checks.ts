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
import { hasText } from "#base/text";
import { findAssociation, isSameInstance } from "#cams/association";
import { failedCheck, skippedCheck } from "#diagnostics/checks";

import type { Extension } from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#aio/config";
import type { Association } from "#cams/association";
import type { Check } from "#diagnostics/checks";

type ExtensionStatus = NonNullable<Extension["currentStatus"]>;

const LIFECYCLE_CHECKS: Record<
  ExtensionStatus,
  Pick<Check, "message" | "remediation" | "status">
> = {
  ASSOCIATED: {
    message: "The app is not installed.",
    remediation: "Run `aio commerce app install`.",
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
    remediation: "Run `aio commerce app associate`.",
    status: "fail",
  },
  UNINSTALLED: {
    message: "The app is not installed.",
    remediation: "Run `aio commerce app install`.",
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

function failed(name: string, error: unknown) {
  return failedCheck(name, "live", error);
}

function skipped(name: string) {
  return skippedCheck(name, "live");
}

function lifecycleCheck(extension: Extension) {
  const status = extension.currentStatus;

  if (!status) {
    return {
      message: "The Commerce App Management Service reports no status.",
      name: "lifecycle",
      scope: "live",
      status: "warn",
    } satisfies Check;
  }

  const version = hasText(extension.currentVersion)
    ? ` Version ${extension.currentVersion}.`
    : "";

  const check = LIFECYCLE_CHECKS[status];

  return {
    ...check,
    message: `${check.message}${version}`,
    name: "lifecycle",
    scope: "live",
  } satisfies Check;
}

/** The live checks, with what they read from CAMS. */
export type LiveDiagnosis = {
  checks: Check[];

  /** The association: `null` when the workspace has none, `undefined` when it couldn't be read. */
  association?: Association | null;

  /** The association's extension, unless it couldn't be read. */
  extension?: Extension;

  /** The error that kept a check from reading the association or its extension. */
  error?: unknown;
};

function associationCheck(
  association: Association,
  instance: string | undefined,
) {
  const { baseUrl, env } = association.instance;

  if (hasText(instance) && !isSameInstance(instance, baseUrl)) {
    return {
      message: `The workspace is associated with ${baseUrl}, not ${instance}.`,
      name: "association",
      remediation:
        "Run `aio commerce app unassociate`, then `aio commerce app associate --instance <base-url>`, to move the app to the other instance.",
      scope: "live",
      status: "fail",
    } satisfies Check;
  }

  return {
    message: `Associated with ${baseUrl} (${env}).`,
    name: "association",
    scope: "live",
    status: "pass",
  } satisfies Check;
}

/**
 * The live checks of `aio commerce app doctor`: a workspace is selected, aio is logged in, the
 * workspace is associated, with `instanceFlag` when given, and the app is installed.
 */
export async function diagnoseLive(instanceFlag: string | undefined) {
  let workspace: Workspace;

  try {
    workspace = readWorkspace();
  } catch (error) {
    return {
      checks: [
        failed("workspace", error),
        skipped("login"),
        skipped("association"),
        skipped("lifecycle"),
      ],
      error,
    } satisfies LiveDiagnosis;
  }

  const checks: Check[] = [
    {
      message: `Workspace ${workspace.workspaceName ?? workspace.workspaceId} of project ${workspace.projectId}.`,
      name: "workspace",
      scope: "live",
      status: "pass",
    },
  ];

  try {
    await createTokenReader()();

    checks.push({
      message: "aio is logged in.",
      name: "login",
      scope: "live",
      status: "pass",
    });
  } catch (error) {
    return {
      checks: [
        ...checks,
        failed("login", error),
        skipped("association"),
        skipped("lifecycle"),
      ],
      error,
    } satisfies LiveDiagnosis;
  }

  let association: Association | null;

  try {
    association = await findAssociation(workspace);
  } catch (error) {
    return {
      checks: [...checks, failed("association", error), skipped("lifecycle")],
      error,
    } satisfies LiveDiagnosis;
  }

  if (!association) {
    return {
      association,
      checks: [
        ...checks,
        {
          message: "The workspace is not associated with a Commerce instance.",
          name: "association",
          remediation: "Run `aio commerce app associate`.",
          scope: "live",
          status: "fail",
        },
        skipped("lifecycle"),
      ],
    } satisfies LiveDiagnosis;
  }

  checks.push(associationCheck(association, instanceFlag));

  try {
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });

    return {
      association,
      checks: [...checks, lifecycleCheck(extension)],
      extension,
    } satisfies LiveDiagnosis;
  } catch (error) {
    return {
      association,
      checks: [...checks, failed("lifecycle", error)],
      error,
    } satisfies LiveDiagnosis;
  }
}
