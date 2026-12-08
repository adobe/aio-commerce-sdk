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
  CommandError,
  commerceFlags,
  createRequestHooks,
} from "@adobe/aio-cli-lib-commerce";
import { AdobeCommerceGraphQLClient } from "@adobe/aio-commerce-lib-api";
import { Args, Flags } from "@oclif/core";
import * as v from "valibot";

import { BaseCommand } from "#lib/command";
import { instanceFlag, storeFlag } from "#lib/flags";
import { JsonRecordSchema } from "#lib/json";
import { readInput, requestFailed, unreachable } from "#lib/request";

import type {
  CommerceGraphQLConfig,
  CommerceGraphQLError,
  CommerceGraphQLResult,
} from "@adobe/aio-commerce-lib-api";

/** How long a request may take before the command gives up on it. */
const TIMEOUT_MS = 15_000;

/** A GraphQL POST body, which the query argument may give instead of a bare document. */
const RequestBodySchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({
    operationName: v.optional(v.string()),
    query: v.string(),
    variables: v.optional(JsonRecordSchema),
  }),
);

/** The values of `--variables`: a JSON object. */
const VariablesSchema = v.pipe(v.string(), v.parseJson(), JsonRecordSchema);

/** Whether a document names a mutation, which may have run before the connection dropped. */
const MUTATION = /\bmutation\b/u;

/** The GraphQL error codes that mean the resource doesn't exist. */
const NOT_FOUND_CODES = new Set(["NOT_FOUND"]);

export default class GraphQL extends BaseCommand<typeof GraphQL> {
  public static override summary =
    "Send a GraphQL request to a Commerce instance";

  public static override description =
    "Sends the request as a POST to the instance's GraphQL API. On SaaS that is the storefront API, which takes no token, unless --admin picks the Admin GraphQL API, which takes the token of your aio login. On PaaS it is the instance's one GraphQL API, with the token. Without --instance, it goes to the instance the .aio of the current folder selects, else the default that aio commerce instance use selects. The response prints on stdout. When it has GraphQL errors, the command prints it and exits with 1. The request is sent once and never repeated.";

  public static override examples = [
    '<%= config.bin %> <%= command.id %> "{ storeConfig { store_code } }"',
    "<%= config.bin %> <%= command.id %> @<FILE> --store <CODE>",
    '<%= config.bin %> <%= command.id %> @<FILE> --variables \'{"sku":"<SKU>"}\'',
    "<%= config.bin %> <%= command.id %> @<FILE> --admin --instance <INSTANCE>",
  ];

  public static override args = {
    query: Args.string({
      description:
        "The GraphQL document, or a JSON body with query, variables and operationName, or @ and the path of a file that holds either.",
      required: true,
    }),
  };

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    admin: Flags.boolean({
      description:
        "Send the request to the Admin GraphQL API of a SaaS instance instead of its storefront API.",
    }),
    instance: instanceFlag,
    store: storeFlag,
    variables: Flags.string({
      description:
        "The values of the document's variables, as a JSON object, or @ and the path of a file that holds one. They override the variables of a JSON body.",
    }),
  };

  public async run() {
    const { args, flags } = this;
    const text = await readInput("query", args.query);
    const body = v.safeParse(RequestBodySchema, text);
    const request = body.success ? body.output : { query: text };

    if (flags.variables !== undefined) {
      request.variables = {
        ...request.variables,
        ...(await readVariables(flags.variables)),
      };
    }

    const instance = await this.resolveInstance(flags.instance);

    if (flags.admin && instance.type !== "saas") {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "admin", value: true },
        exit: "usage",
        message:
          "--admin needs a SaaS instance. A PaaS instance has one GraphQL API, which takes your aio login without it.",
      });
    }

    const base = {
      baseUrl: instance.baseUrl,
      fetchOptions: {
        hooks: createRequestHooks(this.diagnostics),
        redirect: "error",
        retry: 0,
        timeout: TIMEOUT_MS,
      },
      store: flags.store,
    } as const;

    let config: CommerceGraphQLConfig = { ...base, flavor: "saas" };

    if (instance.type === "paas") {
      config = { ...base, auth: await this.readCredentials(), flavor: "paas" };
    } else if (flags.admin) {
      config = {
        ...base,
        auth: await this.readCredentials(),
        endpoint: "admin",
        flavor: "saas",
      };
    }

    const client = new AdobeCommerceGraphQLClient(config);

    this.diagnostics.debug("Built the request", {
      operationName: request.operationName,
      url: client.url,
    });

    if (flags["dry-run"]) {
      return this.preview({
        changes: [
          {
            action: "send",
            resource: "request",
            rows: [
              ["URL", client.url],
              ["Token", config.auth === undefined ? "none" : "your aio login"],
              ["Body", `${Buffer.byteLength(JSON.stringify(request))} bytes`],
            ],
            summary: `Would send a GraphQL request to ${client.url}`,
          },
        ],
        note: "Commerce didn't check the request.",
        target: {
          instance: {
            baseUrl: instance.baseUrl,
            name: instance.name,
            type: instance.type,
          },
          org: await this.readSelectedOrg(),
        },
      });
    }

    let result: CommerceGraphQLResult;

    try {
      result = await client.execute(request);
    } catch (error) {
      throw unreachable(error, {
        mayHaveChanged: MUTATION.test(request.query),
      });
    }

    if (!result.ok) {
      throw this.reportFailure(result.error);
    }

    const response = {
      data: result.data,
      ...(result.extensions && { extensions: result.extensions }),
    };

    this.output.print(JSON.stringify(response, null, 2));
    return { body: response, status: result.status };
  }

  /**
   * The error of a request that failed. A response with GraphQL errors prints on stdout first,
   * since its partial data is part of the result.
   *
   * @param error - Why the request failed.
   */
  private reportFailure(error: CommerceGraphQLError) {
    const { body, code, errors, status } = error;

    if (code === "HTTP") {
      return requestFailed({ body, status });
    }

    if (code === "INVALID_RESPONSE") {
      return new CommandError({
        code: "invalid-graphql-response",
        details: { body, status },
        hint: "Check the instance's base URL. A web page often means a login or an error page answered instead of the API.",
        message:
          "Commerce answered with something that isn't a GraphQL response.",
      });
    }

    this.output.print(JSON.stringify(body, null, 2));

    return new CommandError({
      code: "graphql-error",
      details: {
        body,
        service: { code, message: error.message, name: "Commerce" },
        status,
      },
      exit: NOT_FOUND_CODES.has(code) ? "not-found" : "failed",
      message: `Commerce answered with ${errors.length === 1 ? "a GraphQL error" : `${errors.length} GraphQL errors`}.`,
      rows: errors.map(({ message }) => ["Commerce", message] as const),
    });
  }
}

/**
 * Reads the values `--variables` gives.
 *
 * @param value - The JSON object, or `@` and the path of a file that holds one.
 *
 * @throws A {@link CommandError} `invalid-input` If the file can't be read or the value isn't a
 * JSON object.
 */
async function readVariables(value: string) {
  const variables = v.safeParse(
    VariablesSchema,
    await readInput("variables", value),
  );

  if (!variables.success) {
    throw new CommandError({
      code: "invalid-input",
      details: { input: "variables", value },
      exit: "usage",
      message:
        '--variables takes a JSON object, such as \'{"sku":"MB01"}\', or @ and the path of a file that holds one.',
    });
  }

  return variables.output;
}
