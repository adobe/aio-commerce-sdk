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

import { ProjectDraft, writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";
import aioConfig from "@adobe/aio-lib-core-config";
import aioIms from "@adobe/aio-lib-ims";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";
import { isMap } from "yaml";

import { getPairKey } from "#lib/sync/ext-config";

import type { ExtensionNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Document } from "yaml";

/** The start of the names of the legacy IMS credential inputs. */
export const IMS_INPUT_PREFIX = "AIO_COMMERCE_AUTH_IMS_";

/**
 * Lists the actions of an `ext.config.yaml` that have a legacy IMS credential input.
 *
 * @param doc - The `ext.config.yaml`.
 *
 * @returns The runtime package and the name of each action.
 */
function listImsInputActions(doc: Document) {
  const packages = doc.getIn(["runtimeManifest", "packages"]);

  if (!isMap(packages)) {
    return [];
  }

  return packages.items.flatMap((pkg) => {
    const actions = isMap(pkg.value) ? pkg.value.get("actions") : undefined;

    if (!isMap(actions)) {
      return [];
    }

    return actions.items
      .filter(({ value }) => {
        const inputs = isMap(value) ? value.get("inputs") : undefined;
        return (
          isMap(inputs) &&
          inputs.items.some((input) =>
            getPairKey(input).startsWith(IMS_INPUT_PREFIX),
          )
        );
      })
      .map((action) => ({
        action: getPairKey(action),
        package: getPairKey(pkg),
      }));
  });
}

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

/**
 * Finds the actions of the extension points whose `ext.config.yaml` still has a legacy IMS
 * credential input, as `package/action`.
 *
 * @param root - The project root.
 * @param extensions - The extension points whose `ext.config.yaml` to read.
 *
 * @returns The actions of the runtime packages lib-app generates, and the developer's own.
 */
export async function findImsInputActions(
  root: string,
  extensions: ExtensionNeeds[],
) {
  const files = new ProjectDraft(root);
  const generated: string[] = [];
  const own: string[] = [];

  for (const { extConfigPath, packages } of extensions) {
    // biome-ignore lint/performance/noAwaitInLoops: The edits share one draft, which reads each file once.
    const found = await files.editYaml(extConfigPath, listImsInputActions);

    for (const { action, package: name } of found) {
      if (Object.hasOwn(packages, name)) {
        generated.push(`${name}/${action}`);
      } else {
        own.push(`${name}/${action}`);
      }
    }
  }

  return { generated, own };
}
