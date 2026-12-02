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
import { parse as parseYaml } from "yaml";

import { createTokenReader } from "#aio/auth";
import { readWorkspace } from "#aio/config";
import { instanceMismatch } from "#aio/instance";
import { toCommandError } from "#base/command";
import {
  ASSOCIATE_HINT,
  findAssociation,
  NOT_ASSOCIATED_MESSAGE,
} from "#cams/association";
import { INSTALL_HINT } from "#cams/lifecycle";
import { formatTree } from "#output/style";
import { describeProject } from "#project/app-config-file";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#project/encryption-key";
import { reconcileProject } from "#sync/sync";
import { missingTypeScriptRule } from "#sync/webpack";

import type {
  ActionReference,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { Extension, ExtensionStatus } from "@aio-commerce-sdk/cams-client";
import type { DeclaredRuntimeAction } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import type { Workspace } from "#aio/config";
import type { Association } from "#cams/association";
import type { Log } from "#output/log";
import type { FileChange } from "#project/files";
import type { WebpackTypeScript } from "#sync/webpack";

/**
 * One check of a diagnosis. `remediation` says what to do when it did not pass, and `fixable`
 * whether `aio commerce app sync` fixes it, as a linter's fixable findings.
 */
export type Check = {
  fixable: boolean;
  message: string;
  name: string;
  remediation?: string;
  scope: "live" | "local";
  status: "fail" | "pass" | "skip" | "warn";
};

/** The live checks, with what they read from CAMS. */
export type LiveDiagnosis = {
  checks: Check[];

  /** The association and its extension, or the error that kept a check from reading them. */
  cams:
    | { kind: "associated"; association: Association; extension: Extension }
    | { kind: "not-associated" }
    | { kind: "unreadable"; error: unknown };
};

const SYNC_COMMAND = "aio commerce app sync";
const YAML_FILE = /\.ya?ml$/u;
const SKIPPED = "Skipped because an earlier check failed.";

/**
 * A failed check with the error's message and hint. `commerceEnv`, the deployment type of the
 * Commerce instance the check reads, picks the hint of a CAMS error about access to it.
 */
function failedCheck(
  scope: Check["scope"],
  name: string,
  error: unknown,
  commerceEnv?: CommerceEnv,
) {
  const { hint, message } = toCommandError(error, commerceEnv);
  return {
    fixable: false,
    message,
    name,
    remediation: hint,
    scope,
    status: "fail",
  } satisfies Check;
}

function skippedChecks(scope: Check["scope"], names: string[]) {
  return names.map(
    (name) =>
      ({
        fixable: false,
        message: SKIPPED,
        name,
        scope,
        status: "skip",
      }) satisfies Check,
  );
}

/** Prints each check for people on `log`, then the checks that sync fixes. */
export function reportChecks(checks: Check[], log: Log) {
  for (const { message, name, remediation, status } of checks) {
    const text =
      remediation === undefined
        ? `${name}: ${message}`
        : `${name}: ${message}\n${remediation}`;

    switch (status) {
      case "fail": {
        log.error.tight(text);
        break;
      }

      case "pass": {
        log.success.tight(text);
        break;
      }

      case "skip": {
        log.info.tight(text);
        break;
      }

      default: {
        log.warn.tight(text);
      }
    }
  }

  const fixable = checks
    .filter((item) => item.fixable)
    .map((item) => item.name);

  if (fixable.length > 0) {
    log.info(
      `Run \`${SYNC_COMMAND}\` to fix these checks:\n${formatTree(fixable)}`,
    );
  }
}

/** What a file's content means: its parsed value for JSON and YAML, its text for anything else. */
function meaning(path: string, content: string) {
  if (path.endsWith(".json")) {
    return JSON.stringify(JSON.parse(content));
  }

  return YAML_FILE.test(path) ? JSON.stringify(parseYaml(content)) : content;
}

/** Whether a change alters the file's meaning. Content that doesn't parse compares as text. */
function changesMeaning({ after, before, path }: FileChange) {
  if (before === undefined || after === undefined) {
    return before !== after;
  }

  try {
    return meaning(path, before) !== meaning(path, after);
  } catch {
    return before !== after;
  }
}

function driftCheck(changes: FileChange[]) {
  const paths = changes
    .filter((change) => changesMeaning(change))
    .map((change) => change.path);

  if (paths.length === 0) {
    return {
      fixable: false,
      message: "The project's files match what app.commerce.config needs.",
      name: "drift",
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  return {
    fixable: true,
    message: `Sync would change ${paths.length} file(s):\n${formatTree(paths)}`,
    name: "drift",
    scope: "local",
    status: "fail",
  } satisfies Check;
}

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

async function actionReferencesCheck(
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
    return failedCheck("local", "action-references", error);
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

const NOT_INSTALLED = {
  message: "The app is not installed.",
  remediation: INSTALL_HINT,
  status: "warn",
} as const;
const INSTALLED = { message: "The app is installed.", status: "pass" } as const;

/** How the lifecycle check reports each status of the app's extension. */
const LIFECYCLE: Record<
  ExtensionStatus,
  { message: string; remediation?: string; status: Check["status"] }
> = {
  ASSOCIATED: NOT_INSTALLED,
  INSTALLED,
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
  UNINSTALLED: NOT_INSTALLED,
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
  UPGRADE_SUCCEEDED: INSTALLED,
  UPGRADING: {
    message: "An upgrade is in progress.",
    remediation: "Run `aio commerce app upgrade status --follow`.",
    status: "warn",
  },
};

function lifecycleCheck({ currentStatus, currentVersion }: Extension) {
  if (!currentStatus) {
    return {
      fixable: false,
      message: "The Commerce App Management Service reports no status.",
      name: "lifecycle",
      scope: "live",
      status: "warn",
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

function associationCheck(association: Association, instance?: URL) {
  const mismatch = instanceMismatch(association.instance, instance);

  if (mismatch) {
    return {
      fixable: false,
      message: mismatch.message,
      name: "association",
      remediation: mismatch.hint,
      scope: "live",
      status: "fail",
    } satisfies Check;
  }

  const { baseUrl, env } = association.instance;
  return {
    fixable: false,
    message: `Associated with ${baseUrl} (${env}).`,
    name: "association",
    scope: "live",
    status: "pass",
  } satisfies Check;
}

/**
 * The live checks of `aio commerce app doctor`, in order: a workspace is selected, aio is logged
 * in, the workspace is associated, with `instance` when given, and the app is installed. A check
 * that fails skips the ones after it, but a mismatched `instance` still reads the lifecycle.
 * Never throws.
 *
 * @param instance - The instance that `--instance` names, which the association must match.
 */
export async function liveChecks(instance?: URL) {
  let workspace: Workspace;
  try {
    workspace = readWorkspace();
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: [
        failedCheck("live", "workspace", error),
        ...skippedChecks("live", ["login", "association", "lifecycle"]),
      ],
    } satisfies LiveDiagnosis;
  }

  const workspaceCheck = {
    fixable: false,
    message: `Workspace ${workspace.workspaceName ?? workspace.workspaceId} of project ${workspace.projectId}.`,
    name: "workspace",
    scope: "live",
    status: "pass",
  } satisfies Check;

  const getToken = createTokenReader();
  try {
    await getToken();
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: [
        workspaceCheck,
        failedCheck("live", "login", error),
        ...skippedChecks("live", ["association", "lifecycle"]),
      ],
    } satisfies LiveDiagnosis;
  }

  const loginCheck = {
    fixable: false,
    message: "aio is logged in.",
    name: "login",
    scope: "live",
    status: "pass",
  } satisfies Check;

  let association: Association | null;
  try {
    association = await findAssociation(workspace, getToken);
  } catch (error) {
    return {
      cams: { error, kind: "unreadable" },
      checks: [
        workspaceCheck,
        loginCheck,
        failedCheck("live", "association", error),
        ...skippedChecks("live", ["lifecycle"]),
      ],
    } satisfies LiveDiagnosis;
  }

  if (!association) {
    return {
      cams: { kind: "not-associated" },
      checks: [
        workspaceCheck,
        loginCheck,
        {
          fixable: false,
          message: NOT_ASSOCIATED_MESSAGE,
          name: "association",
          remediation: ASSOCIATE_HINT,
          scope: "live",
          status: "fail",
        },
        ...skippedChecks("live", ["lifecycle"]),
      ],
    } satisfies LiveDiagnosis;
  }

  const checks = [
    workspaceCheck,
    loginCheck,
    associationCheck(association, instance),
  ];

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
        failedCheck("live", "lifecycle", error, association.instance.env),
      ],
    } satisfies LiveDiagnosis;
  }
}
