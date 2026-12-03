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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { LOGIN_HINT } from "@aio-cli-plugin-commerce/common/auth";
import { CommerceCommand } from "@aio-cli-plugin-commerce/common/command";
import {
  CommandError,
  EXIT_CODES,
  toCommandError as toCommonCommandError,
} from "@aio-cli-plugin-commerce/common/errors";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";

import { ENCRYPTION_KEY_ENV_VAR } from "#lib/encryption";
import { enterProject } from "#lib/project";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { ErrorMapper } from "@aio-cli-plugin-commerce/common/errors";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";

/** How to give the credential access to a Commerce instance of each deployment type. */
const COMMERCE_ACCESS_HINTS: Record<CommerceEnv, string> = {
  paas: "Create the credential's technical account as an admin user in the Commerce instance, with the permissions the app needs.",
  saas: "Add the Adobe Commerce as a Cloud Service API to the credential and assign it a profile for the Commerce instance.",
};

/**
 * What the user can do about a failed call to CAMS.
 *
 * @param error - The failed call's error.
 * @param commerceEnv - The deployment type of the instance the call was about, when known.
 */
function camsHint(
  error: CamsClientError,
  commerceEnv: CommerceEnv | undefined,
) {
  switch (error.code) {
    case "commerce-access-denied": {
      return commerceEnv
        ? COMMERCE_ACCESS_HINTS[commerceEnv]
        : `On PaaS: ${COMMERCE_ACCESS_HINTS.paas} On SaaS: ${COMMERCE_ACCESS_HINTS.saas}`;
    }

    case "invalid-token": {
      return LOGIN_HINT;
    }

    case "project-access-denied": {
      return "Add the I/O Management API to the workspace credential.";
    }

    default: {
      return error.retryable ? "Try again in a moment." : undefined;
    }
  }
}

/**
 * Turns a failed call to CAMS into the {@link CommandError} a command reports, with CAMS's code.
 *
 * @param error - An error a command threw, or one of its causes.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 *
 * @returns The command error, or `undefined` when the error is not a failed call to CAMS.
 */
function toCamsCommandError(error: Error, commerceEnv?: CommerceEnv) {
  if (!(error instanceof CamsClientError)) {
    return;
  }

  return new CommandError(
    {
      code: error.code ?? "cams-request-failed",
      exitCode:
        error.status === HTTP_NOT_FOUND
          ? EXIT_CODES.NOT_FOUND
          : EXIT_CODES.FAILED,
      hint: camsHint(error, commerceEnv),
      message: error.message,
    },
    { cause: error },
  );
}

/**
 * Turns any error into the {@link CommandError} that the command reports, as the base command
 * does: a command error, else a failed call to CAMS with CAMS's code, else `unexpected-error`.
 *
 * @param error - What the command threw.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 */
export function toCommandError(error: unknown, commerceEnv?: CommerceEnv) {
  return toCommonCommandError(
    error instanceof Error ? error : new Error(stringifyError(error)),
    [(cause) => toCamsCommandError(cause, commerceEnv)],
  );
}

/**
 * Base class of every command in the plugin: the base command of every `aio commerce` plugin, run
 * from the root of the app project, which reports a failed call to CAMS with CAMS's code.
 */
export abstract class BaseCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  // oclif's manifest reads the static flags only down to the first class without own statics.
  public static override baseFlags = CommerceCommand.baseFlags;

  protected override readonly secretKeys = [ENCRYPTION_KEY_ENV_VAR];

  protected override readonly errorMappers: readonly ErrorMapper[] = [
    (error) => toCamsCommandError(error, this.instance?.env),
  ];

  /** Whether the command runs in an app project, whose root becomes the working directory. */
  protected readonly requiresProject: boolean = true;

  /** The root of the app project the command runs in, which is also the working directory. */
  protected projectRoot!: string;

  /**
   * The Commerce instance the command acts on, set where the command reads its association or
   * selects an instance. A CAMS error about access to the instance tells what its deployment type
   * needs.
   */
  protected instance?: CommerceInstance;

  /**
   * Parses the flags and arguments and, for a command that requires a project, enters it.
   *
   * @throws A {@link CommandError} If the flags or arguments are invalid, or the command runs
   * outside an app project.
   */
  public override async init() {
    await super.init();

    if (this.requiresProject) {
      this.projectRoot = await enterProject();
    }
  }
}
