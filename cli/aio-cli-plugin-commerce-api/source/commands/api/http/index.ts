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
import {
  headerFlag,
  instanceFlag,
  storeViewFlag,
  timeoutFlag,
} from "#lib/flags";
import { parseHeaders, setHeaders } from "#lib/headers";
import { parseBody } from "#lib/json";
import { MAX_PAGES, pageFailed, tooManyPages } from "#lib/pages";
import { readInput, requestFailed, unreachable } from "#lib/request";

import { isListPage, pagePath } from "./paginate";
import { MethodSchema, readErrorData, resolvePath } from "./request";
import {
  RETRY_STATUSES,
  RetriedResponseSchema,
  SAFE_METHODS,
  trackRetries,
} from "./retry";

import type { RetryTracker } from "./retry";

/** The newline a body ends with, which the output's own newline replaces. */
const LAST_NEWLINE = /\n$/u;

/** How often a GET or HEAD is tried again after a transient failure. */
const RETRY_LIMIT = 2;

/**
 * Sends a request and reads the answer.
 *
 * @param method - The client's method for the request's HTTP method.
 * @param path - The path relative to the REST API.
 * @param options - The body, whether the method changes nothing, which says whether a request
 * without an answer may have changed something, and the tracker of the client's retries.
 *
 * @returns The status and the body of a successful answer.
 * @throws A {@link CommandError} `commerce-request-failed` For an HTTP error, or
 * `commerce-unreachable` When Commerce didn't answer.
 */
async function send(
  method: AdobeCommerceHttpClient["get"],
  path: string,
  options: { body?: string; retries: RetryTracker; safe: boolean },
) {
  let response: Response;
  let text: string;

  options.retries.count = 0;

  try {
    response = await method(path, { body: options.body });
    text = await response.text();
  } catch (error) {
    const retried = v.safeParse(RetriedResponseSchema, error);

    if (!retried.success) {
      throw unreachable(error, {
        mayHaveChanged: !options.safe,
        retries: options.retries.count,
      });
    }

    const { data, response: last } = retried.output;
    throw requestFailed({
      body: readErrorData(data),
      retries: options.retries.count,
      status: last.status,
      statusText: last.statusText,
    });
  }

  const { status, statusText } = response;

  if (!response.ok) {
    throw requestFailed({ body: parseBody(text), status, statusText });
  }

  return { status, text };
}

export default class Http extends BaseCommand<typeof Http> {
  public static override summary =
    "Send an HTTP request to a Commerce instance's REST API";

  public static override description =
    "The path is relative to the REST API, so the same request works on SaaS and PaaS: a leading /V1 is optional, and the store view goes where the instance takes it, in the path on PaaS (all when --store-view is omitted) or in the Store header on SaaS. The request carries the token of your aio login. Without --instance, it goes to the instance the .aio of the current folder selects, else the default that aio commerce instance use selects. The response body prints on stdout as Commerce sent it. GET and HEAD are tried again after a transient failure; other methods are sent once.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> GET products/<SKU>",
    "<%= config.bin %> <%= command.id %> POST orders --data @<FILE> --store-view <CODE>",
    "<%= config.bin %> <%= command.id %> DELETE products/<SKU> --instance <INSTANCE> --dry-run",
    '<%= config.bin %> <%= command.id %> GET "products?searchCriteria[pageSize]=200" --paginate',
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
    header: headerFlag,
    instance: instanceFlag,
    paginate: Flags.boolean({
      description:
        "Get every page of a list, such as products or orders, by setting searchCriteria[currentPage], with 100 items a page unless the path sets searchCriteria[pageSize], and print one list with every item. GET only.",
    }),
    "store-view": storeViewFlag,
    timeout: timeoutFlag,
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

    if (flags.paginate && args.method !== "GET") {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "paginate", value: true },
        exit: "usage",
        message: `--paginate gets the pages of a list, so it takes GET, not ${args.method}.`,
      });
    }

    if (body !== undefined && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }

    const instance = await this.resolveInstance(flags.instance);
    const logHooks = createRequestHooks(this.diagnostics);
    const retries = trackRetries(() => {
      this.output.log.warn("Retrying the request automatically…");
    });
    const params = {
      auth: await this.readCredentials(instance, headers),
      fetchOptions: {
        hooks: {
          ...logHooks,
          beforeRequest: [...logHooks.beforeRequest, setHeaders(headers)],
          beforeRetry: [...logHooks.beforeRetry, retries.beforeRetry],
        },
        redirect: "error",
        retry: { limit: RETRY_LIMIT, methods: SAFE_METHODS },
        // ky retries only a status it throws for, and throws for the last one too.
        throwHttpErrors: (code: number) => RETRY_STATUSES.has(code),
        timeout: flags.timeout,
      },
    } as const;
    const config = {
      baseUrl: instance.baseUrl,
      storeViewCode: flags["store-view"],
    };
    const client = new AdobeCommerceHttpClient(
      instance.type === "saas"
        ? { ...params, config: { ...config, flavor: "saas" } }
        : { ...params, config: { ...config, flavor: "paas" } },
    );
    const resolved = resolvePath(args.path, client.url);
    const path = flags.paginate ? pagePath(resolved, 1) : resolved;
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
              ...(flags.paginate
                ? [["Pages", "every page, from this first one"] as const]
                : []),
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

    const method = {
      DELETE: client.delete,
      GET: client.get,
      HEAD: client.head,
      PATCH: client.patch,
      POST: client.post,
      PUT: client.put,
    }[args.method];

    if (flags.paginate) {
      return await this.sendPages(client.get, resolved, retries);
    }

    const { status, text } = await send(method, path, {
      body,
      retries,
      safe,
    });

    if (text !== "") {
      this.output.print(text.replace(LAST_NEWLINE, ""));
    }

    return { body: parseBody(text), status };
  }

  /**
   * Gets every page of a REST list, until it has as many items as the list's `total_count` or a
   * page is empty, and prints one list with every item and the first page's other fields.
   *
   * @param get - The client's `get`.
   * @param path - The list's path relative to the REST API, with its query.
   * @param retries - The tracker of the client's retries.
   *
   * @returns The status of the first page and the list.
   * @throws A {@link CommandError} `too-many-pages` If the list has more than {@link MAX_PAGES}
   * pages, or the error of a page that failed, with the items fetched before it.
   */
  private async sendPages(
    get: AdobeCommerceHttpClient["get"],
    path: string,
    retries: RetryTracker,
  ) {
    const first = await send(get, pagePath(path, 1), { retries, safe: true });
    const firstBody = parseBody(first.text);

    if (!isListPage(firstBody)) {
      this.output.log.warn(
        "The answer isn't a list with items and total_count, so it is the only page.",
      );
      this.output.print(first.text.replace(LAST_NEWLINE, ""));
      return { body: firstBody, status: first.status };
    }

    const pageSize = firstBody.items.length;
    const pages =
      pageSize === 0 ? 1 : Math.ceil(firstBody.total_count / pageSize);

    if (pages > MAX_PAGES) {
      throw tooManyPages(pages);
    }

    const items = [...firstBody.items];
    let page = firstBody;

    for (
      let current = 2;
      current <= MAX_PAGES &&
      items.length < firstBody.total_count &&
      page.items.length > 0;
      current += 1
    ) {
      let next: Awaited<ReturnType<typeof send>>;

      try {
        // biome-ignore lint/performance/noAwaitInLoops: Each page waits for the one before, which says whether there is another.
        next = await send(get, pagePath(path, current), {
          retries,
          safe: true,
        });
      } catch (error) {
        throw error instanceof CommandError
          ? pageFailed(error, { page: current, rowsFetched: items.length })
          : error;
      }

      const nextBody = parseBody(next.text);

      if (!isListPage(nextBody)) {
        break;
      }

      page = nextBody;
      items.push(...page.items);
    }

    const body = { ...firstBody, items };
    this.output.print(JSON.stringify(body));
    return { body, status: first.status };
  }
}
