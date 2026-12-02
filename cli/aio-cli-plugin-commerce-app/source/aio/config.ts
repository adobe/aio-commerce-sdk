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

import { CommerceEnvSchema } from "@adobe/aio-commerce-lib-core/commerce";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { PROD_CAMS_URL, STAGE_CAMS_URL } from "@aio-commerce-sdk/cams-client";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import * as v from "valibot";

import { CommandError } from "#base/error";

import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** The aio config keys of the global default instance, which the facade's `aio commerce instance use` writes. */
const INSTANCE_CONFIG_KEYS = {
  env: "commerce.instance.env",
  url: "commerce.instance.url",
} as const;

/** Overrides the CAMS host, for example to reach a QA deployment. */
const CAMS_URL_ENV_VAR = "AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL";

const NonEmptyStringSchema = v.pipe(v.string(), v.nonEmpty());

/** The part of aio's `project` config that names the App Builder workspace. */
const AioProjectSchema = v.object({
  id: NonEmptyStringSchema,
  org: v.object({ ims_org_id: NonEmptyStringSchema }),
  workspace: v.object({
    id: NonEmptyStringSchema,
    name: v.optional(v.string()),
  }),
});

const DefaultInstanceSchema = v.object({
  env: CommerceEnvSchema,
  url: NonEmptyStringSchema,
});

/** The App Builder workspace of the current folder, as `aio app use` selected it. */
export type Workspace = {
  orgId: string;
  projectId: string;
  workspaceId: string;
  workspaceName: string | undefined;
};

/**
 * Reads the App Builder workspace from aio's config: the `.aio` file of the folder, or the
 * `AIO_PROJECT_*` variables in CI.
 * @throws A {@link CommandError} If no workspace is selected.
 */
export function readWorkspace(): Workspace {
  const project = v.safeParse(AioProjectSchema, aioConfig.get("project"));

  if (!project.success) {
    throw new CommandError({
      code: "workspace-not-selected",
      hint: "Run `aio app use` in the app's folder. In CI, set the AIO_PROJECT_* variables.",
      message: "No App Builder workspace is selected for this folder.",
    });
  }

  const { id, org, workspace } = project.output;

  return {
    orgId: org.ims_org_id,
    projectId: id,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
  };
}

/**
 * Reads the global default instance from aio's config.
 * @returns The instance, or `undefined` when no default is set.
 * @throws A {@link CommandError} If the default has a URL but no valid deployment type.
 */
export function readDefaultInstance(): CommerceInstance | undefined {
  const url: unknown = aioConfig.get(INSTANCE_CONFIG_KEYS.url);

  // An unset CI variable reaches aio's config as an empty AIO_COMMERCE_INSTANCE_URL.
  if (url === undefined || url === "") {
    return;
  }

  try {
    const instance = parseOrThrow(
      DefaultInstanceSchema,
      { env: aioConfig.get(INSTANCE_CONFIG_KEYS.env), url },
      `The default instance in aio's config (${INSTANCE_CONFIG_KEYS.url} and ${INSTANCE_CONFIG_KEYS.env}) is invalid.`,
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

/** The CAMS host: the override variable, else stage or prod as aio's `cli.env` says. */
export function readCamsBaseUrl() {
  return (
    process.env[CAMS_URL_ENV_VAR] ||
    (aioConfig.get("cli.env") === "stage" ? STAGE_CAMS_URL : PROD_CAMS_URL)
  );
}
