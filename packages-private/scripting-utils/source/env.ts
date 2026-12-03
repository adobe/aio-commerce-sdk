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

/// <reference path="./aio/aio-lib-core-config.d.ts" />

/**
 * This module exports shared environment utilities for the AIO Commerce SDK.
 * @packageDocumentation
 */

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";

import config from "@adobe/aio-lib-core-config";
import aioIms from "@adobe/aio-lib-ims";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";

import { readOptionalFile } from "./filesystem/helpers";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";

const UNQUOTED_VALUE = /^[^\s#"'`]*$/u;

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

/** A field of an IMS context: a text, or a list that the `.env` file holds comma-separated. */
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
 * Reads the variables of a `.env` file.
 *
 * @param envPath - The path of the `.env` file.
 *
 * @returns The variables, or `undefined` when there is no file.
 */
export async function readEnvFile(envPath: string) {
  const contents = await readOptionalFile(envPath);

  return contents === undefined ? undefined : parseEnv(contents);
}

/**
 * Quotes a value so a `.env` file reads it back as written: as is when it needs no quotes, else in
 * single quotes, else in double quotes when it holds a single quote.
 */
function envValue(value: string) {
  if (UNQUOTED_VALUE.test(value)) {
    return value;
  }

  // `util.parseEnv` and dotenv keep single-quoted values literal.
  return value.includes("'") ? JSON.stringify(value) : `'${value}'`;
}

/**
 * Writes variables to a `.env` file, each in place of every line that sets it or at the end, and
 * creates the file when it doesn't exist. The file is read and written once.
 *
 * @param envPath - The path of the `.env` file.
 * @param values - The value of each variable, by name.
 */
export async function writeEnvValues(
  envPath: string,
  values: Record<string, string>,
) {
  const entries = Object.entries(values);

  if (entries.length === 0) {
    return;
  }

  let contents = (await readOptionalFile(envPath)) ?? "";

  for (const [name, value] of entries) {
    const line = `${name}=${envValue(value)}`;
    const lines = contents.split("\n");

    if (lines.some((existing) => existing.startsWith(`${name}=`))) {
      contents = lines
        .map((existing) =>
          existing.startsWith(`${name}=`)
            ? `${line}${existing.endsWith("\r") ? "\r" : ""}`
            : existing,
        )
        .join("\n");
    } else {
      const separator = contents === "" || contents.endsWith("\n") ? "" : "\n";
      contents = `${contents}${separator}${line}\n`;
    }
  }

  await writeFile(envPath, contents);
}

/**
 * Sets the `NODE_ENV` environment variable in the app `.env` file, so the web
 * bundler (Parcel) ships the matching React build. Creates the `.env` if absent.
 * @param mode - The environment mode to write into `NODE_ENV`.
 * @param projectRoot - Resolved project root containing the `.env` file.
 */
export async function setNodeEnv(
  mode: "development" | "production",
  projectRoot: string,
) {
  await writeEnvValues(join(projectRoot, ".env"), { NODE_ENV: mode });
}

export type SyncImsCredentialsResult =
  | { ok: true }
  | { ok: false; reason: "missing-env" | "no-ims-context" };

/**
 * Copies the workspace's OAuth Server-to-Server credential from its IMS context to the legacy
 * `AIO_COMMERCE_AUTH_IMS_*` variables of the project's `.env` file, which
 * `@adobe/aio-commerce-lib-auth` reads.
 *
 * @param projectRoot - Resolved project root containing the `.env` file.
 *
 * @throws A {@link CommerceSdkValidationError} If the workspace credentials or the IMS context in
 * aio's config are invalid.
 */
export async function syncImsCredentials(
  projectRoot: string,
): Promise<SyncImsCredentialsResult> {
  const envPath = join(projectRoot, ".env");
  const variables = await readEnvFile(envPath);

  if (variables === undefined) {
    return { ok: false, reason: "missing-env" };
  }

  const credentials = parseOrThrow(
    WorkspaceCredentialsSchema,
    config.get("project.workspace.details.credentials"),
    "The workspace credentials in aio's config are invalid.",
  );

  const name = credentials.find(
    (credential) => credential.integration_type === "oauth_server_to_server",
  )?.name;

  if (!name) {
    return { ok: false, reason: "no-ims-context" };
  }

  const context = parseOrThrow(
    ImsContextSchema,
    await aioIms.context.get(name),
    `The ${name} IMS context in aio's config is invalid.`,
  );

  if (!context) {
    return { ok: false, reason: "no-ims-context" };
  }

  const { data } = context;
  const values = {
    AIO_COMMERCE_AUTH_IMS_CLIENT_ID: data?.client_id,
    AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS: data?.client_secrets,
    AIO_COMMERCE_AUTH_IMS_ORG_ID: data?.ims_org_id,
    AIO_COMMERCE_AUTH_IMS_SCOPES: data?.scopes,
    AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL:
      data?.technical_account_email,
    AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID: data?.technical_account_id,
  };

  const changed: Record<string, string> = {};

  for (const [variable, value] of Object.entries(values)) {
    if (value !== undefined && variables[variable] !== value) {
      changed[variable] = value;
    }
  }

  await writeEnvValues(envPath, changed);
  return { ok: true };
}
