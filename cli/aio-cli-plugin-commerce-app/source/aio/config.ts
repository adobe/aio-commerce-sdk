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

// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { PROD_CAMS_URL, STAGE_CAMS_URL } from "@aio-commerce-sdk/cams-client";

import { CommandError } from "#base/error";
import { hasText } from "#base/text";

import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** The aio config keys of the global default instance, which the facade's `aio commerce instance use` writes. */
export const INSTANCE_CONFIG_KEYS = {
  env: "commerce.instance.env",
  url: "commerce.instance.url",
} as const;

/** Overrides the CAMS host, for example to reach a QA deployment. */
const CAMS_URL_ENV_VAR = "AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL";

const COMMERCE_ENVS = ["paas", "saas"] as const;

/** The App Builder workspace of the current folder, as `aio app use` selected it. */
export type Workspace = {
  orgId: string;
  projectId: string;
  workspaceId: string;
  workspaceName: string | undefined;
};

type AioProjectConfig = {
  id?: string;
  org?: { ims_org_id?: string };
  workspace?: { id?: string; name?: string };
};

/** Whether the value is a Commerce deployment type that CAMS accepts. */
export function isCommerceEnv(
  value: unknown,
): value is CommerceInstance["env"] {
  return COMMERCE_ENVS.some((env) => env === value);
}

/**
 * Reads the App Builder workspace from aio's config: the `.aio` file of the folder, or the
 * `AIO_PROJECT_*` variables in CI.
 * @throws A {@link CommandError} If no workspace is selected.
 */
export function readWorkspace() {
  const project = aioConfig.get("project") as AioProjectConfig | undefined;
  const projectId = project?.id;
  const orgId = project?.org?.ims_org_id;
  const workspaceId = project?.workspace?.id;

  if (!(hasText(projectId) && hasText(orgId) && hasText(workspaceId))) {
    throw new CommandError({
      code: "workspace-not-selected",
      hint: "Run `aio app use` in the app's folder. In CI, set the AIO_PROJECT_* variables.",
      message: "No App Builder workspace is selected for this folder.",
    });
  }

  return {
    orgId,
    projectId,
    workspaceId,
    workspaceName: project?.workspace?.name,
  } satisfies Workspace;
}

/**
 * Reads the global default instance from aio's config.
 * @returns The instance, or `undefined` when no default is set.
 * @throws A {@link CommandError} If the default has a URL but no valid deployment type.
 */
export function readDefaultInstance() {
  const baseUrl = aioConfig.get(INSTANCE_CONFIG_KEYS.url) as string | undefined;

  if (!hasText(baseUrl)) {
    return;
  }

  const env: unknown = aioConfig.get(INSTANCE_CONFIG_KEYS.env);

  if (!isCommerceEnv(env)) {
    throw new CommandError({
      code: "invalid-instance-default",
      hint: "Run `aio commerce instance use` to select the instance again.",
      message: `${INSTANCE_CONFIG_KEYS.env} in aio's config must be paas or saas, not "${String(env)}".`,
    });
  }

  return { baseUrl, env } satisfies CommerceInstance;
}

/** The CAMS host: the override variable, else stage or prod as aio's `cli.env` says. */
export function readCamsBaseUrl() {
  const override = process.env[CAMS_URL_ENV_VAR];

  if (hasText(override)) {
    return override;
  }

  return aioConfig.get("cli.env") === "stage" ? STAGE_CAMS_URL : PROD_CAMS_URL;
}
