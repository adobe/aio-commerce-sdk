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
import { isHTTPError } from "ky";
import * as v from "valibot";

import { isListPage, pagePath } from "#commands/api/http/paginate";
import {
  MethodSchema,
  readErrorData,
  resolvePath,
} from "#commands/api/http/request";
import {
  RETRY_STATUSES,
  SAFE_METHODS,
  trackRetries,
} from "#commands/api/http/retry";
import { BaseCommand } from "#lib/command";
import { headerFlag, storeViewFlag, timeoutFlag } from "#lib/flags";
import { parseHeaders, setHeaders } from "#lib/headers";
import { ResolvedInstanceSchema } from "#lib/instance";
import { formatBody, parseBody } from "#lib/json";
import { MAX_PAGES, pageFailed, tooManyPages } from "#lib/pages";
import {
  readInput,
  requestFailed,
  tokenSource,
  unreachable,
} from "#lib/request";

import type { JsonValue } from "type-fest";
import type { RetryTracker } from "#commands/api/http/retry";
import type { TokenSource } from "#lib/request";

/** How often a GET or HEAD is tried again after a transient failure. */
const RETRY_LIMIT = 2;

/**
 * Sends a request and reads the answer.
 *
 * @param method - The client's method for the request's HTTP method.
 * @param path - The path relative to the REST API.
 * @param options - The body, whether the method changes nothing, which says whether a request
 * without an answer may have changed something, the tracker of the client's retries, and where
 * the token came from.
 *
 * @returns The status and the body of a successful answer.
 * @throws A {@link CommandError} `commerce-request-failed` For an HTTP error, or
 * `commerce-unreachable` When Commerce didn't answer.
 */
async function send(
  method: AdobeCommerceHttpClient["get"],
  path: string,
  options: {
    body?: string;
    retries: RetryTracker;
    safe: boolean;
    token: TokenSource;
  },
) {
  let response: Response;
  let text: string;

  options.retries.count = 0;

  try {
    response = await method(path, { body: options.body });
    text = await response.text();
  } catch (error) {
    // ky throws an HTTPError for a status it retried, with the body of the last response in `data`.
    if (!isHTTPError(error)) {
      throw unreachable(error, {
        mayHaveChanged: !options.safe,
        retries: options.retries.count,
      });
    }

    const { data, response: last } = error;
    throw requestFailed({
      body: readErrorData(data),
      retries: options.retries.count,
      status: last.status,
      statusText: last.statusText,
      token: options.token,
    });
  }

  const { status, statusText } = response;

  if (!response.ok) {
    throw requestFailed({
      body: parseBody(text),
      status,
      statusText,
      token: options.token,
    });
  }

  return { status, text };
}

export default class Http extends BaseCommand<typeof Http> {
  public static override summary =
    "Send an HTTP request to a Commerce instance's REST API";

  public static override description =
    "The path is relative to the REST API, so the same request works on SaaS and PaaS: a leading /V1 is optional, and the store view goes where the instance takes it, in the path on PaaS (all when --store-view is omitted) or in the Store header on SaaS. The request carries the token of your aio login. Without --instance, it goes to the instance this project selects, else the default that aio commerce instance use selects. The response body prints on stdout, a JSON body indented. GET and HEAD are tried again after a transient failure; other methods are sent once.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> GET products/<SKU>",
    "<%= config.bin %> <%= command.id %> POST orders --data @<FILE> --store-view <CODE>",
    "<%= config.bin %> <%= command.id %> DELETE products/<SKU> --instance <INSTANCE> --dry-run",
    '<%= config.bin %> <%= command.id %> GET "products?searchCriteria[pageSize]=200" --paginate',
  ];

  public static override args = {
    method: Args.custom<v.InferOutput<typeof MethodSchema>>({
      description: "The HTTP method: GET, POST, PUT, PATCH, DELETE or HEAD.",
      parse: (method) => Promise.resolve(v.parse(MethodSchema, method)),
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
    ...commerceFlags.instance,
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
        : await readInput("data", flags.data);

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

    const instance = await this.requireInstance(flags.instance, {
      answer: ResolvedInstanceSchema,
    });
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
              // On PaaS the store view is in the URL; on SaaS it is this header.
              ...(instance.type === "saas" && flags["store-view"] !== undefined
                ? [["Store", flags["store-view"]] as const]
                : []),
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
      return await this.sendPages(client.get, resolved, {
        retries,
        token: tokenSource(headers),
      });
    }

    const { status, text } = await send(method, path, {
      body,
      retries,
      safe,
      token: tokenSource(headers),
    });

    if (text !== "") {
      this.output.print(formatBody(text));
    }

    return { body: parseBody(text), status };
  }

  /**
   * Gets every page of a REST list, until it has as many items as the list's `total_count` or a
   * page is empty, and prints one list with every item and the first page's other fields. A
   * spinner names the page from the second one on.
   *
   * @param get - The client's `get`.
   * @param path - The list's path relative to the REST API, with its query.
   * @param request - The tracker of the client's retries, and where the token came from.
   *
   * @returns The status of the first page and the list.
   * @throws A {@link CommandError} `too-many-pages` If the list has more than {@link MAX_PAGES}
   * pages, or the error of a page that failed, with the items fetched before it.
   */
  private async sendPages(
    get: AdobeCommerceHttpClient["get"],
    path: string,
    request: { retries: RetryTracker; token: TokenSource },
  ) {
    const first = await send(get, pagePath(path, 1), {
      ...request,
      safe: true,
    });
    const firstBody = parseBody(first.text);

    if (!isListPage(firstBody)) {
      this.output.log.warn(
        "The answer isn't a list with items and total_count, so it is the only page.",
      );
      this.output.print(formatBody(first.text));
      return { body: firstBody, status: first.status };
    }

    const pageSize = firstBody.items.length;
    const pages =
      pageSize === 0 ? 1 : Math.ceil(firstBody.total_count / pageSize);

    if (pages > MAX_PAGES) {
      throw tooManyPages(pages);
    }

    const items = [...firstBody.items];

    if (pageSize > 0 && items.length < firstBody.total_count) {
      await this.output.spinner("Reading page 2", async (phase) =>
        this.readPages(get, path, {
          ...request,
          items,
          phase,
          total: firstBody.total_count,
        }),
      );
    }

    const body = { ...firstBody, items };
    this.output.print(JSON.stringify(body, null, 2));
    return { body, status: first.status };
  }

  /**
   * Gets the pages of a REST list after the first, until the list has `total` items or a page is
   * empty, and adds their items to `items`. While the spinner animates, a retry renames its phase
   * instead of printing a warning under it.
   *
   * @param get - The client's `get`.
   * @param path - The list's path relative to the REST API, with its query.
   * @param pages - The tracker of the client's retries, where the token came from, the items so
   * far, the list's `total_count`, and the spinner's phase.
   *
   * @throws The error of a page that failed, with the items fetched before it.
   */
  private async readPages(
    get: AdobeCommerceHttpClient["get"],
    path: string,
    pages: {
      retries: RetryTracker;
      token: TokenSource;
      items: JsonValue[];
      total: number;
      phase: (message: string) => void;
    },
  ) {
    const { items, phase, retries, token, total } = pages;
    let current = 2;

    if (this.output.quiet) {
      retries.announce = () => {
        phase(`Reading page ${current}, trying again`);
      };
    }

    for (; current <= MAX_PAGES && items.length < total; current += 1) {
      phase(`Reading page ${current}`);

      let next: Awaited<ReturnType<typeof send>>;

      try {
        // biome-ignore lint/performance/noAwaitInLoops: Each page waits for the one before, which says whether there is another.
        next = await send(get, pagePath(path, current), {
          retries,
          safe: true,
          token,
        });
      } catch (error) {
        throw error instanceof CommandError
          ? pageFailed(error, { page: current, rowsFetched: items.length })
          : error;
      }

      const page = parseBody(next.text);

      if (!isListPage(page) || page.items.length === 0) {
        return;
      }

      items.push(...page.items);
    }
  }
}
