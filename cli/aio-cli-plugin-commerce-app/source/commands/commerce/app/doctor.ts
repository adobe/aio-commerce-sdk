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

import { Flags } from "@oclif/core";

import { readWorkspace } from "#aio-config";
import { createTokenReader } from "#auth";
import { BaseCommand } from "#base-command";
import { findAssociation, isSameInstance } from "#cams";
import { failedCheck, localChecks, reportChecks, skippedCheck } from "#checks";
import { ExitCode } from "#command-error";
import { associatedInstanceFlag } from "#flags";

import type { Extension } from "@aio-commerce-sdk/cams-client";
import type { Workspace } from "#aio-config";
import type { Association } from "#cams";
import type { Check } from "#checks";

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

async function lifecycleCheck(association: Association): Promise<Check> {
  try {
    const extension = await association.client.getExtensionById({
      extensionId: association.extensionId,
    });
    const status = extension.currentStatus;
    if (!status) {
      return {
        message: "The Commerce App Management Service reports no status.",
        name: "lifecycle",
        scope: "live",
        status: "warn",
      };
    }

    const version = extension.currentVersion
      ? ` Version ${extension.currentVersion}.`
      : "";
    const check = LIFECYCLE_CHECKS[status];
    return {
      ...check,
      message: `${check.message}${version}`,
      name: "lifecycle",
      scope: "live",
    };
  } catch (error) {
    return failed("lifecycle", error);
  }
}

export default class Doctor extends BaseCommand<typeof Doctor> {
  public static override summary =
    "Diagnose the app's project files, workspace, association and installation.";

  public static override description =
    "Checks, without changing anything, the project's files first: that sync would change none of them, that the runtime actions app.commerce.config references exist, that the encryption key is valid when a config field is a password, and that webpack compiles TypeScript actions. Then it checks that a workspace is selected, aio is logged in, the workspace is associated with a Commerce instance and the app is installed there. An explicit --instance is compared with the association, never used instead of it. Exits with 1 when a check fails.";

  public static override enableJsonFlag = true;

  public static override flags = {
    instance: associatedInstanceFlag,
    local: Flags.boolean({
      description:
        "Check only the project's files, without calling any service.",
    }),
  };

  public async run() {
    const checks = [
      ...(await localChecks(this.projectRoot)),
      ...(this.flags.local ? [] : await this.liveChecks()),
    ];

    if (!this.jsonEnabled()) {
      reportChecks(checks);
    }

    if (checks.some((check) => check.status === "fail")) {
      if (this.jsonEnabled()) {
        this.logJson({ checks });
      }

      return this.exit(ExitCode.Failed);
    }

    return { checks };
  }

  private async liveChecks(): Promise<Check[]> {
    let workspace: Workspace;
    try {
      workspace = readWorkspace();
    } catch (error) {
      return [
        failed("workspace", error),
        skipped("login"),
        skipped("association"),
        skipped("lifecycle"),
      ];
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
      return [
        ...checks,
        failed("login", error),
        skipped("association"),
        skipped("lifecycle"),
      ];
    }

    let association: Association | null;
    try {
      association = await findAssociation(workspace);
    } catch (error) {
      return [...checks, failed("association", error), skipped("lifecycle")];
    }

    if (!association) {
      return [
        ...checks,
        {
          message: "The workspace is not associated with a Commerce instance.",
          name: "association",
          remediation: "Run `aio commerce app associate`.",
          scope: "live",
          status: "fail",
        },
        skipped("lifecycle"),
      ];
    }

    checks.push(this.associationCheck(association));
    checks.push(await lifecycleCheck(association));
    return checks;
  }

  private associationCheck(association: Association): Check {
    const { baseUrl, env } = association.instance;
    const { instance } = this.flags;

    if (instance && !isSameInstance(instance, baseUrl)) {
      return {
        message: `The workspace is associated with ${baseUrl}, not ${instance}.`,
        name: "association",
        remediation:
          "Run `aio commerce app unassociate`, then `aio commerce app associate --instance <base-url>`, to move the app to the other instance.",
        scope: "live",
        status: "fail",
      };
    }

    return {
      message: `Associated with ${baseUrl} (${env}).`,
      name: "association",
      scope: "live",
      status: "pass",
    };
  }
}
