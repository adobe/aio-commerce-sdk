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
import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import aioConfig from "@adobe/aio-lib-core-config";
import {
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";
import { Flags } from "@oclif/core";
import * as v from "valibot";

import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** `--instance` of a command that acts on the associated instance, which the flag only checks. */
export const associatedInstanceFlag = Flags.url({
  description:
    "Base URL of the Commerce instance. It must be the instance the workspace is associated with.",
  helpValue: "<base-url>",
});

/** `--instance` and `--instance-env` of a command that picks the instance to associate. */
export const instanceFlags = {
  instance: Flags.url({
    dependsOn: ["instance-env"],
    description: "Base URL of the Commerce instance.",
    helpValue: "<base-url>",
  }),
  "instance-env": Flags.option({
    dependsOn: ["instance"],
    description: "Deployment type of the instance that --instance names.",
    options: COMMERCE_ENVS,
  })(),
};

/** The global default instance in aio's config. */
const DefaultInstanceSchema = v.object({
  env: CommerceEnvSchema,
  url: v.pipe(v.string(), v.url()),
});

const TRAILING_SLASHES = /\/+$/u;

/** A base URL as the URL standard writes it, without a trailing slash. */
function normalizeBaseUrl(url: string) {
  return new URL(url).href.replace(TRAILING_SLASHES, "");
}

/**
 * Reads the global default instance from aio's config.
 *
 * @returns The instance, or `undefined` when no default is set.
 * @throws A {@link CommandError} If the default has no valid URL or deployment type.
 */
function readDefaultInstance(): CommerceInstance | undefined {
  const keys = { env: "commerce.instance.env", url: "commerce.instance.url" };
  const url = aioConfig.get(keys.url);

  // An unset CI variable reaches aio's config as an empty AIO_COMMERCE_INSTANCE_URL.
  if (url === undefined || url === "") {
    return;
  }

  const instance = v.safeParse(DefaultInstanceSchema, {
    env: aioConfig.get(keys.env),
    url,
  });

  if (!instance.success) {
    throw new CommandError({
      code: "invalid-instance-default",
      hint: "Run `aio commerce instance use` to select the instance again.",
      message: new CommerceSdkValidationError(
        `The default instance in aio's config (${keys.url} and ${keys.env}) is invalid.`,
        { issues: instance.issues },
      ).display(),
    });
  }

  return {
    baseUrl: normalizeBaseUrl(instance.output.url),
    env: instance.output.env,
  };
}

/**
 * Selects the instance for a new association: `--instance` with `--instance-env`, else the global
 * default.
 *
 * @param flags - `--instance` and `--instance-env`, when given.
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
      exitCode: EXIT_CODES.USAGE,
      hint: "Pass --instance and --instance-env, or select a default with `aio commerce instance use`.",
      message: "No Commerce instance to associate with.",
    });
  }

  return defaultInstance;
}

/**
 * Checks that `--instance`, when given, names the instance the workspace is associated with,
 * ignoring a trailing slash and the case of the host.
 *
 * @param associated - The associated instance, with its URL as CAMS sent it.
 * @param flag - `--instance`, when given.
 *
 * @throws A {@link CommandError} If the flag names another instance.
 */
export function assertSameInstance(
  associated: CommerceInstance,
  flag: URL | undefined,
) {
  const flagUrl = flag && normalizeBaseUrl(flag.href);
  // CAMS stores the URL without validating it, so a URL that doesn't parse is compared as it is.
  const associatedUrl = URL.canParse(associated.baseUrl)
    ? normalizeBaseUrl(associated.baseUrl)
    : associated.baseUrl;

  if (flagUrl && flagUrl !== associatedUrl) {
    throw new CommandError({
      code: "instance-mismatch",
      hint: "Leave out --instance to use the associated instance. To move the app, run `aio commerce app unassociate`, then `aio commerce app associate --instance <base-url>`.",
      message: `The workspace is associated with ${associated.baseUrl}, not ${flagUrl}.`,
    });
  }
}
