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
import ky, { isHTTPError, SchemaValidationError } from "ky";
import * as v from "valibot";

import { GENERATED_PACKAGE } from "#lib/aio/app-config";
import { ConfigValueSchema, FieldSchema } from "#lib/business-config/fields";
import { ScopeSchema } from "#lib/business-config/scopes";
import { APP_CONFIG_PATH } from "#lib/files";

import type { LoadedAppConfig } from "@adobe/aio-cli-lib-app-config";
import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { Workspace } from "#lib/aio/config";
import type { Value } from "#lib/business-config/fields";

/** How errors name the actions that serve the app's business configuration. */
const BUSINESS_CONFIG_NAME = "app's business configuration";

const PROTOCOL_PATTERN = /(?:^\w+:|^)\/\//u;
const EDGE_SLASHES_PATTERN = /^\/+|\/+$/gu;
const LOCALHOST_HTTP_PATTERN = /^http:\/\/localhost/u;
const ADOBE_APIHOST_PATTERNS = [
  /adobeioruntime\.net/u,
  /deploy-service.*\.app-builder.*\.adp\.adobe\.io\/runtime/u,
];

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

function stripProtocol(url: string) {
  return url.replace(PROTOCOL_PATTERN, "");
}

function trimSlashes(segment: string) {
  return segment.replace(EDGE_SLASHES_PATTERN, "");
}

function joinUrl(origin: string, ...segments: string[]) {
  return [origin, ...segments].map(trimSlashes).filter(Boolean).join("/");
}

/**
 * Builds the URL of each action and sequence in one loaded app config, using the remote-dev URL
 * layout of `aio app get-url`.
 */
function getActionUrls(
  config: LoadedAppConfig,
  namespace: string,
): [string, string][] {
  const packages = config.manifest.full?.packages;

  if (!packages) {
    return [];
  }

  const cleanApihost = stripProtocol(config.ow.apihost);
  const cleanHostname = stripProtocol(config.app.hostname);
  const cleanDefaultHostname = stripProtocol(config.app.defaultHostname);
  const apihostIsCustom = !ADOBE_APIHOST_PATTERNS.some((pattern) =>
    pattern.test(cleanApihost),
  );
  const hostnameIsCustom = cleanHostname !== cleanDefaultHostname;
  const protocol = LOCALHOST_HTTP_PATTERN.test(config.ow.apihost)
    ? "http"
    : "https";

  const formatUrl = (
    pkgName: string,
    actionName: string,
    webSegment: string,
  ) => {
    if (webSegment && hostnameIsCustom) {
      return joinUrl(
        `https://${namespace}.${trimSlashes(cleanHostname)}`,
        "api",
        config.ow.apiversion,
        webSegment,
        pkgName,
        actionName,
      );
    }

    if (apihostIsCustom) {
      return joinUrl(
        `${protocol}://${trimSlashes(cleanApihost)}`,
        "api",
        config.ow.apiversion,
        webSegment,
        namespace,
        pkgName,
        actionName,
      );
    }

    return joinUrl(
      `https://${namespace}.adobeioruntime.net`,
      "api",
      config.ow.apiversion,
      webSegment,
      pkgName,
      actionName,
    );
  };

  return Object.entries(packages).flatMap(([rawPkgName, pkg]) => {
    if (!pkg) {
      return [];
    }

    const pkgName =
      rawPkgName === config.manifest.packagePlaceholder
        ? config.ow.package
        : rawPkgName;
    const definitions = [
      ...Object.entries(pkg.actions ?? {}),
      ...Object.entries(pkg.sequences ?? {}),
    ];

    return definitions.map(([actionName, action]): [string, string] => {
      const webArg = action?.annotations?.["web-export"] || action?.web;
      const webSegment =
        webArg && webArg !== "no" && webArg !== "false" ? "web" : "";

      return [
        `${pkgName}/${actionName}`,
        formatUrl(pkgName, actionName, webSegment),
      ];
    });
  });
}

/**
 * Reads the URLs of the `config` and `scope-tree` actions that lib-app generates, as
 * `aio app get-url` does, from the app config in the working directory and its workspace.
 *
 * @throws A {@link CommandError} `invalid-project-file` If aio can't read the app config,
 * `workspace-not-selected` if the project has no Runtime namespace,
 * or `business-config-missing` if the app config declares no business configuration actions.
 */
export async function readActionUrls() {
  const loaded = await load({ validateAppConfig: false }).catch(
    (error: unknown) => {
      throw new CommandError(
        {
          code: "invalid-project-file",
          hint: `Fix ${APP_CONFIG_PATH}, then run the command again.`,
          message: `${APP_CONFIG_PATH} can't be read: ${stringifyError(error)}`,
        },
        { cause: error },
      );
    },
  );

  const configs = Object.values(loaded.all);
  const urls = Object.fromEntries(
    configs.flatMap((entry) => {
      if (!entry.ow.namespace) {
        throw new CommandError({
          code: "workspace-not-selected",
          hint: "Run `aio app use` in the app's folder. In CI, set the AIO_RUNTIME_* variables.",
          message: "The app project has no Runtime namespace.",
        });
      }

      return getActionUrls(entry, entry.ow.namespace);
    }),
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
  const token = await readToken();
  const urls = await readActionUrls();
  const client = ky.create({
    headers: {
      Authorization: `Bearer ${token}`,
      "x-gw-ims-org-id": workspace.orgId,
    },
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
