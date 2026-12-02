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

import {
  COMMERCE_ENVS,
  CommerceEnvSchema,
} from "@adobe/aio-commerce-lib-core/commerce";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { Flags } from "@oclif/core";
import * as v from "valibot";

import { CommandError, ExitCode } from "#base/error";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** `--instance` of the commands that act on the instance the workspace is associated with. */
export const associatedInstanceFlag = Flags.url({
  description:
    "Base URL of the Commerce instance. It must be the instance the workspace is associated with.",
  helpValue: "<base-url>",
});

/** `--instance` and `--instance-env` of the commands that choose an instance for a new association. */
export const instanceFlags = {
  instance: {
    ...associatedInstanceFlag,
    dependsOn: ["instance-env"],
    description: "Base URL of the Commerce instance.",
  },
  "instance-env": Flags.option({
    dependsOn: ["instance"],
    description: "Deployment type of the instance that --instance names.",
    options: COMMERCE_ENVS,
  })(),
};

const TRAILING_SLASHES = /\/+$/u;

/** Normalizes a base URL as the URL standard does, without a trailing slash. */
function normalizeBaseUrl(url: string) {
  return (URL.canParse(url) ? new URL(url).href : url).replace(
    TRAILING_SLASHES,
    "",
  );
}

/**
 * Reads the global default instance from aio's config.
 *
 * @returns The instance, or `undefined` when no default is set.
 * @throws A {@link CommandError} If the default has a URL but no valid deployment type.
 */
function readDefaultInstance(): CommerceInstance | undefined {
  const keys = { env: "commerce.instance.env", url: "commerce.instance.url" };
  const url: unknown = aioConfig.get(keys.url);

  // An unset CI variable reaches aio's config as an empty AIO_COMMERCE_INSTANCE_URL.
  if (url === undefined || url === "") {
    return;
  }

  try {
    const instance = parseOrThrow(
      v.object({ env: CommerceEnvSchema, url: v.string() }),
      { env: aioConfig.get(keys.env), url },
      `The default instance in aio's config (${keys.url} and ${keys.env}) is invalid.`,
    );

    return { baseUrl: instance.url, env: instance.env };
  } catch (error) {
    throw new CommandError(
      {
        code: "invalid-instance-default",
        hint: "Run `aio commerce instance use` to select the instance again.",
        message: stringifyError(error),
      },
      { cause: error },
    );
  }
}

/**
 * The instance for a new association: `--instance` with `--instance-env`, else the global default.
 *
 * @throws A {@link CommandError} If there is neither.
 */
export function selectInstance(flags: {
  instance?: URL;
  "instance-env"?: CommerceEnv;
}): CommerceInstance {
  const { instance, "instance-env": env } = flags;

  if (instance && env) {
    return { baseUrl: normalizeBaseUrl(instance.href), env };
  }

  const defaultInstance = readDefaultInstance();

  if (!defaultInstance) {
    throw new CommandError({
      code: "missing-input",
      exitCode: ExitCode.Usage,
      hint: "Pass --instance and --instance-env, or select a default with `aio commerce instance use`.",
      message: "No Commerce instance to associate with.",
    });
  }

  return defaultInstance;
}

/**
 * Compares `--instance` with the instance the workspace is associated with, ignoring a trailing
 * slash and the case of the host.
 *
 * @returns The `instance-mismatch` error when the flag names another instance, else `undefined`.
 */
export function instanceMismatch(
  associated: CommerceInstance,
  flag: URL | undefined,
) {
  const flagUrl = flag && normalizeBaseUrl(flag.href);

  if (!flagUrl || flagUrl === normalizeBaseUrl(associated.baseUrl)) {
    return;
  }

  return new CommandError({
    code: "instance-mismatch",
    hint: "Leave out --instance to use the associated instance. To move the app, run `aio commerce app unassociate`, then `aio commerce app associate --instance <base-url>`.",
    message: `The workspace is associated with ${associated.baseUrl}, not ${flagUrl}.`,
  });
}
