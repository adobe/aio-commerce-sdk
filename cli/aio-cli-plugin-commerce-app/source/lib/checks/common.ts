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

import { formatList } from "@adobe/aio-cli-lib-commerce/output";

import { toCommandError } from "#lib/command";

import type {
  Check as CoreCheck,
  Output,
} from "@adobe/aio-cli-lib-commerce/output";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";

/**
 * One check of a diagnosis. `fixable` says whether `aio commerce app sync` fixes it, as a linter's
 * fixable findings, and `scope` whether it reads the project's files or calls services.
 */
export type Check = CoreCheck & {
  fixable: boolean;
  message: string;
  scope: "live" | "local";
};

const SYNC_COMMAND = "aio commerce app sync";
/** The message of a check that didn't run because an earlier one failed. */
const SKIPPED = "Skipped because an earlier check failed.";

/**
 * Creates a failed check with the error's message, and its hint and next commands as the
 * remediation.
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
  const { hint, message, next } = toCommandError(error, commerceEnv);
  const steps = [
    ...(hint === undefined ? [] : [hint]),
    ...next.map(
      ({ command, label }) => `${label} with \`${command.join(" ")}\`.`,
    ),
  ];

  return {
    fixable: false,
    message,
    name,
    remediation: steps.length === 0 ? undefined : steps.join(" "),
    scope,
    status: "failed",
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
        status: "skipped",
      }) satisfies Check,
  );
}

/**
 * Prints the checks as the command's result, then the checks that sync fixes.
 *
 * @param checks - The checks, in order.
 * @param output - The command's output.
 */
export function reportChecks(checks: Check[], output: Output) {
  output.checks(checks);

  const fixable = checks
    .filter((item) => item.fixable)
    .map((item) => item.name);

  if (fixable.length > 0) {
    output.log.info(
      `Run \`${SYNC_COMMAND}\` to fix these checks:\n${formatList(fixable)}`,
    );
  }
}
