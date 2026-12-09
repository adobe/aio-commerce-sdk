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

import { toCommandError } from "#lib/command";

import type { Check as CoreCheck } from "@adobe/aio-cli-lib-commerce/output";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";

/** What people read in place of each check's name. */
const LABELS = {
  "action-references": "Action references",
  "aio-instance": "Instance in .aio",
  "aio-updates": "aio updates",
  association: "Association",
  drift: "Generated files",
  "encryption-key": "Encryption key",
  "lib-app": "lib-app",
  lifecycle: "Installation",
  login: "Login",
  migrate: "Migrations",
  "plugin-app": "aio app plugin",
  webpack: "Webpack config",
  workspace: "Workspace",
};

/** The headings the checks print under: the project's files, or the services. */
export const GROUPS = {
  local: "Project files",
  live: "Workspace and installation",
};

/** The `fix` of the checks that `aio commerce app sync` fixes. */
export const SYNC_FIX = { command: ["aio", "commerce", "app", "sync"] };

/** One check of a diagnosis. `files` lists the files it found, for scripts. */
export type Check = CoreCheck & {
  message: string;
  name: keyof typeof LABELS;
  files?: string[];
};

/** The message of a check that didn't run because an earlier one failed. */
const SKIPPED = "an earlier check failed.";

/**
 * Creates a failed check with the error's message, its hint as the remediation and its next
 * commands.
 *
 * @param name - The check's name.
 * @param error - What kept the check from passing.
 * @param commerceEnv - The deployment type of the Commerce instance the check reads, which picks
 * the hint of a CAMS error about access to it.
 */
export function createFailedCheck(
  name: Check["name"],
  error: unknown,
  commerceEnv?: CommerceEnv,
) {
  const { hint, message, next } = toCommandError(error, commerceEnv);

  return {
    message,
    name,
    next,
    remediation: hint,
    status: "failed",
  } satisfies Check;
}

/**
 * Creates the checks `names`, skipped because an earlier check failed, or for `reason`.
 *
 * @param names - The checks' names.
 * @param reason - Why they didn't run, when it isn't a failed check.
 */
export function createSkippedChecks(names: Check["name"][], reason = SKIPPED) {
  return names.map(
    (name) => ({ message: reason, name, status: "skipped" }) satisfies Check,
  );
}

/**
 * Gives each check its label and the heading it prints under.
 *
 * @param group - The heading.
 * @param checks - The checks.
 */
export function labelChecks(group: string, checks: Check[]) {
  return checks.map((check) => ({
    ...check,
    group,
    label: LABELS[check.name],
  }));
}
