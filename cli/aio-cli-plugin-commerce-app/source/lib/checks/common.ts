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
import { formatTree } from "#lib/output/style";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { Log } from "#lib/output/log";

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

const SYNC_COMMAND = "aio commerce app sync";
/** The message of a check that didn't run because an earlier one failed. */
const SKIPPED = "Skipped because an earlier check failed.";

/**
 * Creates a passed check.
 *
 * @param scope - Whether the check reads the project's files or calls services.
 * @param name - The check's name.
 * @param message - What passed.
 */
export function createPassedCheck(
  scope: Check["scope"],
  name: string,
  message: string,
) {
  return {
    fixable: false,
    message,
    name,
    scope,
    status: "pass",
  } satisfies Check;
}

/**
 * Creates a failed check with the error's message and hint.
 *
 * @param scope - Whether the check reads the project's files or calls services.
 * @param name - The check's name.
 * @param error - What kept the check from passing.
 * @param commerceEnv - The deployment type of the Commerce instance the check reads, which picks
 * the hint of a CAMS error about access to it.
 */
export function createFailedCheck(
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

/**
 * Creates the checks `names`, skipped because an earlier check failed.
 *
 * @param scope - Whether the checks read the project's files or call services.
 * @param names - The checks' names.
 */
export function createSkippedChecks(scope: Check["scope"], names: string[]) {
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

/**
 * Prints each check for people, then the checks that sync fixes.
 *
 * @param checks - The checks, in order.
 * @param log - Where it prints them.
 */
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
