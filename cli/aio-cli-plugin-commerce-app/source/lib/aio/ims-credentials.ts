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

/// <reference path="./aio-lib-core-config.d.ts" />

import { writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";
import aioConfig from "@adobe/aio-lib-core-config";
import aioIms from "@adobe/aio-lib-ims";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";

/** The credentials of the workspace in aio's config, as `aio app use` wrote them. */
const WorkspaceCredentialsSchema = v.nullish(
  v.array(
    v.object({
      integration_type: v.nullish(v.string()),
      name: v.nullish(v.string()),
    }),
  ),
  [],
);

/** A field of an IMS context: a text, or a list that the dot-env file holds comma-separated. */
const ImsContextFieldSchema = v.optional(
  v.pipe(
    v.union([v.string(), v.array(v.string())]),
    v.transform((value) => (Array.isArray(value) ? value.join(",") : value)),
  ),
);

/** The fields of an OAuth Server-to-Server IMS context that the legacy variables hold. */
const ImsContextSchema = v.nullish(
  v.object({
    data: v.nullish(
      v.object({
        client_id: ImsContextFieldSchema,
        client_secrets: ImsContextFieldSchema,
        ims_org_id: ImsContextFieldSchema,
        scopes: ImsContextFieldSchema,
        technical_account_email: ImsContextFieldSchema,
        technical_account_id: ImsContextFieldSchema,
      }),
    ),
  }),
);

/**
 * Copies the workspace's OAuth Server-to-Server credential from its IMS context to the legacy
 * `AIO_COMMERCE_AUTH_IMS_*` variables of the project's dot-env file, which
 * `@adobe/aio-commerce-lib-auth` reads. It does nothing when the workspace has no such credential
 * or aio has no IMS context for it.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommerceSdkValidationError} If the workspace credentials or the IMS context in
 * aio's config are invalid.
 */
export async function syncImsCredentials(root: string) {
  const credentials = parseOrThrow(
    WorkspaceCredentialsSchema,
    aioConfig.get("project.workspace.details.credentials"),
    "The workspace credentials in aio's config are invalid.",
  );

  const name = credentials.find(
    (credential) => credential.integration_type === "oauth_server_to_server",
  )?.name;

  if (!name) {
    return;
  }

  const context = parseOrThrow(
    ImsContextSchema,
    await aioIms.context.get(name),
    `The ${name} IMS context in aio's config is invalid.`,
  );

  const data = context?.data;

  if (!data) {
    return;
  }

  await writeDotEnv(root, {
    AIO_COMMERCE_AUTH_IMS_CLIENT_ID: data.client_id,
    AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS: data.client_secrets,
    AIO_COMMERCE_AUTH_IMS_ORG_ID: data.ims_org_id,
    AIO_COMMERCE_AUTH_IMS_SCOPES: data.scopes,
    AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL: data.technical_account_email,
    AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID: data.technical_account_id,
  });
}
