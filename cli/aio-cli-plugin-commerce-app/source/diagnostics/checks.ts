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
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#project/encryption-key";
import { describeProject } from "#project/lib-app";
import { reconcileProject } from "#sync/sync";
import { TYPESCRIPT_WEBPACK_CONFIG } from "#sync/webpack";

import type {
  ActionReference,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { Extension, ExtensionStatus } from "@aio-commerce-sdk/cams-client";
import type { DeclaredRuntimeAction } from "@aio-commerce-sdk/scripting-utils/aio/app-config";
import type { Association } from "#cams/association";
import type { Log } from "#output/log";
import type { FileChange } from "#sync/files";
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

/** The local checks after `lib-app`, in the order they run. */
const LOCAL_CHECKS = [
  "drift",
  "action-references",
  "encryption-key",
  "webpack",
];

/** The live checks, in the order they run. */
const LIVE_CHECKS = ["workspace", "login", "association", "lifecycle"];

function check(
  scope: Check["scope"],
  name: string,
  status: Check["status"],
  message: string,
  more: { fixable?: boolean; remediation?: string } = {},
) {
  return {
    fixable: more.fixable ?? false,
    message,
    name,
    remediation: more.remediation,
    scope,
    status,
  };
}

/**
 * A failed check, with the error's message and hint.
 *
 * @param commerceEnv - The deployment type of the Commerce instance the check reads, which picks
 * the hint of a CAMS error about access to it.
 */
function failedCheck(
  scope: Check["scope"],
  name: string,
  error: unknown,
  commerceEnv?: CommerceEnv,
) {
  const { hint, message } = toCommandError(error, commerceEnv);
  return check(scope, name, "fail", message, { remediation: hint });
}

function skippedChecks(scope: Check["scope"], names: string[]) {
  return names.map((name) => check(scope, name, "skip", SKIPPED));
}

/** Prints each check for people on `log`, then the checks that sync fixes. */
export function reportChecks(checks: Check[], log: Log) {
  const print: Record<Check["status"], (message: string) => void> = {
    fail: log.error.tight,
    pass: log.success.tight,
    skip: log.info.tight,
    warn: log.warn.tight,
  };

  for (const { message, name, remediation, status } of checks) {
    const text = [`${name}: ${message}`, remediation]
      .filter(Boolean)
      .join("\n");
    print[status](text);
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
    return check(
      "local",
      "drift",
      "pass",
      "The project's files match what app.commerce.config needs.",
    );
  }

  return check(
    "local",
    "drift",
    "fail",
    `Sync would change ${paths.length} file(s):\n${formatTree(paths)}`,
    { fixable: true },
  );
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
  const name = "action-references";

  if (references.length === 0) {
    return check(
      "local",
      name,
      "pass",
      "app.commerce.config references no runtime actions.",
    );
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
    return failedCheck("local", name, error);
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
    return check(
      "local",
      name,
      "pass",
      `The ${references.length} runtime action(s) app.commerce.config references exist.`,
    );
  }

  const hasWebhookActions = references.some((ref) =>
    ref.configPath.startsWith("webhooks"),
  );
  const remediation =
    "Declare each action in the ext.config.yaml of its extension point, and write its file.";

  return check(
    "local",
    name,
    "fail",
    `app.commerce.config references runtime actions that don't work:\n${formatTree(problems)}`,
    {
      remediation: hasWebhookActions
        ? `${remediation} Webhook actions must be web actions.`
        : remediation,
    },
  );
}

async function encryptionKeyCheck(root: string, needed: boolean) {
  const name = "encryption-key";

  if (!needed) {
    return check(
      "local",
      name,
      "pass",
      "No config field is a password, so no encryption key is needed.",
    );
  }

  try {
    await requireValidEncryptionKey(root);
  } catch (error) {
    const { code, hint, message } = toCommandError(error);
    return check("local", name, "fail", message, {
      fixable: code === "encryption-key-not-set",
      remediation: hint,
    });
  }

  return check(
    "local",
    name,
    "pass",
    `${ENCRYPTION_KEY_ENV_VAR}, which the actions with password fields read, is valid.`,
  );
}

function webpackCheck(webpack: WebpackTypeScript) {
  if (webpack.status === "not-needed") {
    return check(
      "local",
      "webpack",
      "pass",
      "The actions are JavaScript, so webpack needs no TypeScript rule.",
    );
  }

  if (webpack.status === "missing") {
    return check(
      "local",
      "webpack",
      "warn",
      `${webpack.path} has no rule that compiles TypeScript actions that the plugin can find.`,
      {
        remediation: `Make sure it compiles .ts files, as this config does:\n${TYPESCRIPT_WEBPACK_CONFIG}`,
      },
    );
  }

  if (webpack.status === "created") {
    return check(
      "local",
      "webpack",
      "fail",
      `The project has no webpack config that compiles TypeScript actions. Sync creates ${webpack.path}.`,
      { fixable: true },
    );
  }

  return check(
    "local",
    "webpack",
    "pass",
    `${webpack.path} compiles TypeScript actions.`,
  );
}

/**
 * The problems that sync can't fix in a project it just wrote: runtime actions that
 * app.commerce.config references and that don't work. Only the checks that did not pass. Never
 * throws.
 *
 * @param root - The project root.
 * @param description - What the project needs, from its lib-app.
 * @param options.scope - The extension point whose action references to check, as a hook runs it.
 */
export async function problemsAfterSync(
  root: string,
  description: ProjectDescription,
  options: { scope?: string } = {},
) {
  const { scope } = options;
  const references = description.actionReferences.filter(
    (reference) => scope === undefined || reference.extensionPointId === scope,
  );
  const problem = await actionReferencesCheck(root, references);
  return problem.status === "pass" ? [] : [problem];
}

/**
 * The local checks of `aio commerce app doctor`, in order: lib-app, drift, action-references,
 * encryption-key, webpack. A project lib-app can't describe fails `lib-app` and skips the rest;
 * files sync can't read fail `drift` and skip `webpack`. Never throws.
 */
export async function localChecks(root: string) {
  let description: ProjectDescription;
  try {
    description = await describeProject(root);
  } catch (error) {
    return [
      failedCheck("local", "lib-app", error),
      ...skippedChecks("local", LOCAL_CHECKS),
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
    [webpack] = skippedChecks("local", ["webpack"]);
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
    return check(
      "live",
      "lifecycle",
      "warn",
      "The Commerce App Management Service reports no status.",
    );
  }

  const { message, remediation, status } = LIFECYCLE[currentStatus];
  return check(
    "live",
    "lifecycle",
    status,
    `${message} Version ${currentVersion}.`,
    { remediation },
  );
}

function associationCheck(association: Association, instance?: URL) {
  const mismatch = instanceMismatch(association.instance, instance);

  if (mismatch) {
    return check("live", "association", "fail", mismatch.message, {
      remediation: mismatch.hint,
    });
  }

  const { baseUrl, env } = association.instance;
  return check(
    "live",
    "association",
    "pass",
    `Associated with ${baseUrl} (${env}).`,
  );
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
  const checks: Check[] = [];
  let cams: LiveDiagnosis["cams"];
  let step = "workspace";
  let association: Association | null = null;
  try {
    const workspace = readWorkspace();
    checks.push(
      check(
        "live",
        "workspace",
        "pass",
        `Workspace ${workspace.workspaceName ?? workspace.workspaceId} of project ${workspace.projectId}.`,
      ),
    );

    step = "login";
    const getToken = createTokenReader();
    await getToken();
    checks.push(check("live", "login", "pass", "aio is logged in."));

    step = "association";
    association = await findAssociation(workspace, getToken);

    if (association) {
      checks.push(associationCheck(association, instance));
      step = "lifecycle";
      const extension = await association.client.getExtensionById({
        extensionId: association.extensionId,
      });
      checks.push(lifecycleCheck(extension));
      cams = { association, extension, kind: "associated" };
    } else {
      checks.push(
        check("live", "association", "fail", NOT_ASSOCIATED_MESSAGE, {
          remediation: ASSOCIATE_HINT,
        }),
      );
      cams = { kind: "not-associated" };
    }
  } catch (error) {
    checks.push(failedCheck("live", step, error, association?.instance.env));
    cams = { error, kind: "unreadable" };
  }

  return {
    cams,
    checks: [
      ...checks,
      ...skippedChecks("live", LIVE_CHECKS.slice(checks.length)),
    ],
  };
}
