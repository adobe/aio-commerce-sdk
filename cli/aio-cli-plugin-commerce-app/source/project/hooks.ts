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
import aioIms from "@adobe/aio-lib-ims";
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import * as v from "valibot";

import {
  envFilePath,
  readEnvVariables,
  writeEnvValue,
} from "#project/env-file";

/** The extension point whose actions read the IMS credentials from legacy inputs. */
export const EXTENSIBILITY_EXTENSION_POINT_ID = "commerce/extensibility/1";

/** The legacy input of each field of an OAuth Server-to-Server IMS context. */
const IMS_CREDENTIAL_VARIABLES = {
  client_id: "AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
  client_secrets: "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS",
  ims_org_id: "AIO_COMMERCE_AUTH_IMS_ORG_ID",
  scopes: "AIO_COMMERCE_AUTH_IMS_SCOPES",
  technical_account_email: "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL",
  technical_account_id: "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID",
} as const;

/** The credentials of the workspace in aio's config, as `aio app use` wrote them. */
const WorkspaceCredentialsSchema = v.nullish(
  v.array(
    v.looseObject({
      integration_type: v.nullish(v.string()),
      name: v.nullish(v.string()),
    }),
  ),
  [],
);

const ImsContextSchema = v.looseObject({
  data: v.nullish(v.record(v.string(), v.unknown())),
});

/** Writes the `NODE_ENV` the web build bundles React for to the project's `.env` file. */
export async function setNodeEnv(
  root: string,
  mode: "development" | "production",
) {
  await writeEnvValue(envFilePath(root), "NODE_ENV", mode);
}

/**
 * Copies the workspace's OAuth Server-to-Server credential from its IMS context to the legacy
 * `AIO_COMMERCE_AUTH_IMS_*` variables of the project's `.env` file. Does nothing without a
 * `.env` file or such a credential.
 */
export async function syncImsCredentials(root: string) {
  const envPath = envFilePath(root);

  const variables = await readEnvVariables(envPath);

  const credentials = parseOrThrow(
    WorkspaceCredentialsSchema,
    aioConfig.get("project.workspace.details.credentials"),
    "The workspace credentials in aio's config are invalid.",
  );

  const name = credentials.find(
    (credential) => credential.integration_type === "oauth_server_to_server",
  )?.name;

  if (variables === undefined || !name) {
    return;
  }

  const context = parseOrThrow(
    ImsContextSchema,
    await aioIms.context.get(name),
    `The ${name} IMS context in aio's config is invalid.`,
  );

  for (const [field, variable] of Object.entries(IMS_CREDENTIAL_VARIABLES)) {
    const value = context.data?.[field];

    if (value === undefined) {
      continue;
    }

    const text = Array.isArray(value) ? value.join(",") : String(value);

    if (variables[variable] !== text) {
      // biome-ignore lint/performance/noAwaitInLoops: each write reads the file the previous one wrote.
      await writeEnvValue(envPath, variable, text);
    }
  }
}
