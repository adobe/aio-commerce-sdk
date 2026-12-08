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
import { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import { Args, Flags } from "@oclif/core";
import * as v from "valibot";

import { BaseCommand } from "#lib/command";
import { instanceFlag, storeFlag } from "#lib/flags";
import { readInput, requestFailed, unreachable } from "#lib/request";

import {
  MethodSchema,
  parseBody,
  parseHeaders,
  readErrorData,
  resolvePath,
} from "./request";
import { RETRY_STATUSES, RetriedResponseSchema, SAFE_METHODS } from "./retry";

/** How long a request may take before the command gives up on it. */
const TIMEOUT_MS = 15_000;

/** The newline a body ends with, which the output's own newline replaces. */
const LAST_NEWLINE = /\n$/u;

/** How often a GET or HEAD is tried again after a transient failure. */
const RETRY_LIMIT = 2;

export default class Http extends BaseCommand<typeof Http> {
  public static override summary =
    "Send an HTTP request to a Commerce instance's REST API";

  public static override description =
    "The path is relative to the REST API, so the same request works on SaaS and PaaS: a leading /V1 is optional, and the store view goes where the instance takes it, in the path on PaaS (all when --store is omitted) or in the Store header on SaaS. The request carries the token of your aio login. Without --instance, it goes to the instance the .aio of the current folder selects, else the default that aio commerce instance use selects. The response body prints on stdout as Commerce sent it. GET and HEAD are tried again after a transient failure; other methods are sent once.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> GET products/<SKU>",
    "<%= config.bin %> <%= command.id %> POST orders --data @<FILE> --store <CODE>",
    "<%= config.bin %> <%= command.id %> DELETE products/<SKU> --instance <INSTANCE> --dry-run",
  ];

  public static override args = {
    method: Args.custom<v.InferOutput<typeof MethodSchema>>({
      description: "The HTTP method: GET, POST, PUT, PATCH, DELETE or HEAD.",
      parse: async (method) =>
        await Promise.resolve(v.parse(MethodSchema, method)),
    })({ required: true }),
    path: Args.string({
      description:
        "The path under the REST API, with its query, such as products/<SKU> or V1/orders?searchCriteria[pageSize]=10.",
      required: true,
    }),
  };

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    data: Flags.string({
      description:
        "The request body, or @ and the path of a file that holds it. Sent as JSON unless --header sets Content-Type.",
      helpValue: "<body>",
    }),
    header: Flags.string({
      char: "H",
      description: "A request header, as NAME:VALUE. Repeat it to send more.",
      helpValue: "<header>",
      multiple: true,
    }),
    instance: instanceFlag,
    store: storeFlag,
  };

  public async run() {
    const { args, flags } = this;
    const safe = SAFE_METHODS.includes(args.method.toLowerCase());
    const headers = parseHeaders(flags.header ?? []);
    const body =
      flags.data === undefined
        ? undefined
        : await readInput("--data", flags.data);

    if (body !== undefined && safe) {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "data", value: flags.data },
        exit: "usage",
        message: `A ${args.method} request has no body, so it can't take --data.`,
      });
    }

    if (body !== undefined && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }

    const instance = await this.resolveInstance(flags.instance);
    const params = {
      auth: await this.readCredentials(),
      fetchOptions: {
        hooks: createRequestHooks(this.diagnostics),
        redirect: "error",
        retry: { limit: RETRY_LIMIT, methods: SAFE_METHODS },
        // ky retries only a status it throws for, and throws for the last one too.
        throwHttpErrors: (code: number) => RETRY_STATUSES.has(code),
        timeout: TIMEOUT_MS,
      },
    } as const;
    const config = { baseUrl: instance.baseUrl, storeViewCode: flags.store };
    const client = new AdobeCommerceHttpClient(
      instance.type === "saas"
        ? { ...params, config: { ...config, flavor: "saas" } }
        : { ...params, config: { ...config, flavor: "paas" } },
    );
    const path = resolvePath(args.path, client.url);
    const url = `${client.url}${path}`;

    this.diagnostics.debug("Built the request", { method: args.method, url });

    if (flags["dry-run"]) {
      return this.preview({
        changes: [
          {
            action: "send",
            resource: "request",
            rows: [
              ["Method", args.method],
              ["URL", url],
              ...(body === undefined
                ? []
                : [["Body", `${Buffer.byteLength(body)} bytes`] as const]),
            ],
            summary: `Would send ${args.method} ${url}`,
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

    const send = {
      DELETE: client.delete,
      GET: client.get,
      HEAD: client.head,
      PATCH: client.patch,
      POST: client.post,
      PUT: client.put,
    }[args.method];

    let response: Response;
    let text: string;

    try {
      response = await send(path, { body, headers });
      text = await response.text();
    } catch (error) {
      const retried = v.safeParse(RetriedResponseSchema, error);

      if (!retried.success) {
        throw unreachable(error, { mayHaveChanged: !safe });
      }

      const { data, response: last } = retried.output;
      throw requestFailed({
        body: readErrorData(data),
        status: last.status,
        statusText: last.statusText,
      });
    }

    const { status, statusText } = response;

    if (!response.ok) {
      throw requestFailed({ body: parseBody(text), status, statusText });
    }

    if (text !== "") {
      this.output.print(text.replace(LAST_NEWLINE, ""));
    }

    return { body: parseBody(text), status };
  }
}
