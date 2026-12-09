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

import { load } from "@adobe/aio-cli-lib-app-config";
import { CommandError, createRequestHooks } from "@adobe/aio-cli-lib-commerce";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
} from "@adobe/aio-commerce-lib-core/responses";
import { utils } from "@adobe/aio-lib-runtime";
import ky, { isHTTPError, SchemaValidationError } from "ky";
import * as v from "valibot";

import { GENERATED_PACKAGE } from "#lib/aio/app-config";
import { ConfigValueSchema, FieldSchema } from "#lib/business-config/fields";
import { ScopeSchema } from "#lib/business-config/scopes";
import { APP_CONFIG_PATH } from "#lib/files";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { Workspace } from "#lib/aio/config";
import type { Value } from "#lib/business-config/fields";

/** How errors name the actions that serve the app's business configuration. */
const BUSINESS_CONFIG_NAME = "app's business configuration";

const ScopeTreeSchema = v.object({ scopes: v.array(ScopeSchema) });

const SyncedScopeTreeSchema = v.object({
  ...ScopeTreeSchema.entries,
  synced: v.boolean(),
});

const ConfigSchema = v.object({
  schema: v.array(FieldSchema),
  values: v.object({ config: v.array(ConfigValueSchema) }),
});

const ErrorBodySchema = v.object({
  error: v.optional(v.string()),
  issues: v.optional(v.array(v.object({ message: v.string() }))),
  message: v.optional(v.string()),
});

/**
 * Reads the URLs of the `config` and `scope-tree` actions that lib-app generates, as
 * `aio app get-url` does, from the app config in the working directory and its workspace.
 *
 * @throws A {@link CommandError} `invalid-project-file` If aio can't read the app config,
 * `workspace-not-selected` if the project has no Runtime namespace,
 * or `business-config-missing` if the app config declares no business configuration actions.
 */
export async function readActionUrls() {
  let loaded: Awaited<ReturnType<typeof load>>;
  try {
    loaded = await load({ validateAppConfig: false });
  } catch (error) {
    throw new CommandError(
      {
        code: "invalid-project-file",
        hint: `Fix ${APP_CONFIG_PATH}, then run the command again.`,
        message: `${APP_CONFIG_PATH} can't be read: ${stringifyError(error)}`,
      },
      { cause: error },
    );
  }

  const configs = Object.values(loaded.all);

  if (configs.some(({ ow }) => (ow.namespace ?? "") === "")) {
    throw new CommandError({
      code: "workspace-not-selected",
      hint: "Run `aio app use` in the app's folder. In CI, set the AIO_RUNTIME_* variables.",
      message: "The app project has no Runtime namespace.",
    });
  }

  const urls = Object.fromEntries(
    configs.flatMap((app) => Object.entries(utils.getActionUrls(app, true))),
  );
  const config = urls[`${GENERATED_PACKAGE}/config`];
  const scopeTree = urls[`${GENERATED_PACKAGE}/scope-tree`];

  if (config === undefined || scopeTree === undefined) {
    throw new CommandError({
      code: "business-config-missing",
      hint: "Add businessConfig to app.commerce.config, then run `aio commerce app sync` and `aio app deploy`.",
      message: "The app has no business configuration.",
    });
  }

  return { config, scopeTree };
}

/**
 * Creates the client of the deployed app's business configuration actions.
 *
 * @param options - `urls` the URLs of the actions, `orgId` the organization of the workspace,
 * `token` the user's access token and `diagnostics` the command's, which log each request.
 */
export function createBusinessConfigClient(options: {
  urls: { config: string; scopeTree: string };
  orgId: string;
  token: string;
  diagnostics: Diagnostics;
}) {
  const { urls, orgId, token, diagnostics } = options;
  const client = ky.create({
    headers: { Authorization: `Bearer ${token}`, "x-gw-ims-org-id": orgId },
    hooks: createRequestHooks(diagnostics),
  });

  return {
    /** Reads the roots of the scope tree. */
    readScopeTree: async () => {
      const { scopes } = await client.get(urls.scopeTree).json(ScopeTreeSchema);
      return scopes;
    },

    /**
     * Saves the websites, stores and store views of a Commerce instance as the app's Commerce
     * scopes, and reads the scope tree back.
     *
     * @param instance - The instance's base URL and deployment type.
     *
     * @returns The roots of the scope tree, and `synced` false when the app kept the Commerce
     * scopes it had.
     */
    syncCommerceScopes: async (instance: {
      baseUrl: string;
      type: CommerceEnv;
    }) =>
      await client
        .post(`${urls.scopeTree}/commerce`, {
          json: {
            commerceBaseUrl: instance.baseUrl,
            commerceEnv: instance.type,
          },
        })
        .json(SyncedScopeTreeSchema),

    /** Removes the app's Commerce scopes from its scope tree. */
    unsyncCommerceScopes: async () => {
      await client.delete(`${urls.scopeTree}/commerce`);
    },

    /**
     * Reads the schema and the values at a scope. Password values come masked.
     *
     * @param scopeId - The scope's id.
     * @param commerceEnv - The deployment type whose fields the schema keeps.
     */
    readConfig: async (scopeId: string, commerceEnv: CommerceEnv) =>
      await client
        .get(urls.config, { searchParams: { commerceEnv, scopeId } })
        .json(ConfigSchema),

    /**
     * Sets values at a scope. A `null` value removes the scope's own value, so that the scope
     * inherits it again.
     *
     * @param scopeId - The scope's id.
     * @param config - The values to set.
     */
    writeConfig: async (
      scopeId: string,
      config: { name: string; value: Value | null }[],
    ) => {
      await client.patch(urls.config, { json: { config, scopeId } });
    },
  };
}

/**
 * Creates the client of the business configuration actions of the app deployed in the
 * workspace, with the user's token.
 *
 * @param workspace - The project's workspace.
 * @param diagnostics - The command's diagnostics, which log each request.
 * @param readToken - Reads the user's token.
 */
export async function openBusinessConfig(
  workspace: Pick<Workspace, "orgId">,
  diagnostics: Diagnostics,
  readToken: () => Promise<string>,
) {
  return createBusinessConfigClient({
    diagnostics,
    orgId: workspace.orgId,
    token: await readToken(),
    urls: await readActionUrls(),
  });
}

/**
 * Turns a failed request to the app's business configuration actions into the
 * {@link CommandError} a command reports.
 *
 * @param error - An error a command threw, or one of its causes.
 *
 * @returns The command error, or `undefined` when the error is not a failed request to the app.
 */
export function toBusinessConfigError(error: Error) {
  if (error instanceof SchemaValidationError) {
    return new CommandError(
      {
        code: "business-config-request-failed",
        details: { service: { name: BUSINESS_CONFIG_NAME } },
        hint: "Deploy the app again with `aio app deploy`, so that it runs the project's lib-app version.",
        message: `The ${BUSINESS_CONFIG_NAME} answered in a shape the plugin does not know.`,
      },
      { cause: error },
    );
  }

  if (!isHTTPError(error)) {
    return;
  }

  const { status } = error.response;
  const body = v.safeParse(ErrorBodySchema, error.data);
  const message = body.success ? body.output.message : undefined;
  // A failed scope sync answers a generic message, with the reason in `error`.
  const service = {
    code: String(status),
    message: (body.success ? body.output.error : undefined) ?? message,
    name: BUSINESS_CONFIG_NAME,
  };

  if (status === HTTP_BAD_REQUEST) {
    const issues = body.success
      ? body.output.issues?.map((issue) => issue.message)
      : undefined;

    return new CommandError(
      {
        code: "invalid-input",
        details: { issues, service },
        exit: "usage",
        hint: issues?.join("\n"),
        message: `The app refused the value: ${message ?? "no reason given"}`,
      },
      { cause: error },
    );
  }

  if (status === HTTP_UNAUTHORIZED || status === HTTP_FORBIDDEN) {
    return new CommandError(
      {
        code: "business-config-access-denied",
        details: { service },
        hint: "If not, log in again with `aio login`.",
        message: "The app refused the login.",
        possibleCauses: [
          "Are you logged in with `aio login` as a user of the workspace's organization?",
        ],
      },
      { cause: error },
    );
  }

  if (status === HTTP_NOT_FOUND) {
    return new CommandError(
      {
        code: "business-config-not-deployed",
        details: { service },
        hint: "Deploy the app with `aio app deploy`.",
        message:
          "The workspace has no deployed business configuration actions.",
      },
      { cause: error },
    );
  }

  return new CommandError(
    {
      code: "business-config-request-failed",
      details: { service },
      message: `The ${BUSINESS_CONFIG_NAME} answered with HTTP ${status}.`,
      retryable: status >= HTTP_INTERNAL_SERVER_ERROR || status === 429,
    },
    { cause: error },
  );
}
