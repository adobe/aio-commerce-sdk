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
import {
  AdobeCommerceGraphQLClient,
  AdobeCommerceHttpClient,
} from "@adobe/aio-commerce-lib-api";
import { Args, Flags } from "@oclif/core";

import {
  CURRENT_PAGE,
  findPagedList,
  withItems,
} from "#commands/api/graphql/paginate";
import { readRequest } from "#commands/api/graphql/request";
import { catalogHeaders, inferStoreCodes } from "#commands/api/graphql/stores";
import { BaseCommand } from "#lib/command";
import { headerFlag, storeViewFlag, timeoutFlag } from "#lib/flags";
import { parseHeaders, setHeaders } from "#lib/headers";
import { ResolvedInstanceSchema } from "#lib/instance";
import { MAX_PAGES, pageFailed, tooManyPages } from "#lib/pages";
import {
  refusalCauses,
  requestFailed,
  tokenSource,
  unreachable,
} from "#lib/request";

import type {
  CommerceGraphQLConfig,
  CommerceGraphQLError,
  GraphQLRequest,
} from "@adobe/aio-commerce-lib-api";
import type { ResolvedInstance } from "#lib/instance";
import type { Refusal, TokenSource } from "#lib/request";

/** Whether a document names a mutation, which may have run before the connection dropped. */
const MUTATION = /\bmutation\b/u;

/** The refusal each GraphQL error code of a refusal stands for. */
const CODE_REFUSALS = new Map<string, Refusal>([
  ["UNAUTHENTICATED", "unauthenticated"],
  ["UNAUTHORIZED", "forbidden"],
]);

/**
 * The token a request carries, as a `--dry-run` shows it: the Authorization of `--header`, which
 * goes with every request, else aio's login when the API takes it, else none.
 *
 * @param headers - The headers of `--header`.
 * @param config - The client's config.
 */
function describeToken(headers: Headers, config: CommerceGraphQLConfig) {
  if (tokenSource(headers) === "header") {
    return "the one --header gives";
  }

  return config.auth === undefined ? "none" : "your aio login";
}

export default class GraphQL extends BaseCommand<typeof GraphQL> {
  public static override summary =
    "Send a GraphQL request to a Commerce instance";

  public static override description =
    "Sends the request as a POST to the instance's GraphQL API. On SaaS that is the storefront API, which takes no token, unless --admin picks the Admin GraphQL API, which takes the token of your aio login. On PaaS it is the instance's one GraphQL API, with the token. Without --instance, it goes to the instance this project selects, else the default that aio commerce instance use selects. On the storefront API of a SaaS instance, --store-view, --store and --website send the Catalog Service headers. The command reads the codes you leave out from the instance with your aio login: a store or a website stands for its default store view. The response prints on stdout. When it has GraphQL errors, the command prints it and exits with 1. The request is sent once and never repeated.";

  public static override examples = [
    '<%= config.bin %> <%= command.id %> "{ storeConfig { store_code } }"',
    "<%= config.bin %> <%= command.id %> @<FILE> --store-view <CODE>",
    '<%= config.bin %> <%= command.id %> @<FILE> --variables \'{"sku":"<SKU>"}\'',
    "<%= config.bin %> <%= command.id %> @<FILE> -F sku=<SKU> -F pageSize=20 --paginate",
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
    field: Flags.string({
      char: "F",
      description:
        "A variable, as NAME=VALUE. A value that is JSON, such as 20, true or {...}, goes as that JSON, @ and a path as the file's text, and any other value as a string. Repeat it to set more. It overrides --variables.",
      helpValue: "<key=value>",
      multiple: true,
    }),
    header: headerFlag,
    ...commerceFlags.instance,
    operation: Flags.string({
      description:
        "The operation to run, when the document has more than one. It replaces the operationName of a JSON body.",
      helpValue: "<name>",
    }),
    paginate: Flags.boolean({
      description:
        "Get every page of a list, such as products, and print one list with every item. The document declares $currentPage, passes it to the list's currentPage argument, and selects page_info { total_pages } next to items.",
    }),
    store: Flags.string({
      description:
        "The code of the store, the level between the website and the store view, such as main_website_store, for the Magento-Store-Code header. Without --store-view, its default store view. SaaS storefront API only.",
      helpValue: "<code>",
    }),
    "store-view": storeViewFlag,
    timeout: timeoutFlag,
    variables: Flags.string({
      description:
        "The values of the document's variables, as a JSON object, or @ and the path of a file that holds one. They override the variables of a JSON body.",
      helpValue: "<json>",
    }),
    website: Flags.string({
      description:
        "The code of the website, such as base, for the Magento-Website-Code header. Without --store-view or --store, the default store view of its default store. SaaS storefront API only.",
      helpValue: "<code>",
    }),
  };

  public async run() {
    const { args, flags } = this;
    const request = await readRequest(args.query, flags);
    const headers = parseHeaders(flags.header ?? []);

    if (flags.paginate && !CURRENT_PAGE.test(request.query)) {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "paginate", value: true },
        exit: "usage",
        hint: "Declare query ($currentPage: Int) and pass currentPage: $currentPage to the list, with page_info { total_pages } next to its items.",
        message: "--paginate needs a document that declares $currentPage.",
      });
    }

    const instance = await this.requireInstance(flags.instance, {
      answer: ResolvedInstanceSchema,
    });

    if (flags.admin && instance.type !== "saas") {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "admin", value: true },
        exit: "usage",
        message:
          "--admin needs a SaaS instance. A PaaS instance has one GraphQL API, which takes your aio login without it.",
      });
    }

    const storefront = instance.type === "saas" && !flags.admin;
    const codes = await this.readStoreCodes(storefront, instance, headers);
    const logHooks = createRequestHooks(this.diagnostics);
    const base = {
      baseUrl: instance.baseUrl,
      fetchOptions: {
        hooks: {
          ...logHooks,
          beforeRequest: [
            ...logHooks.beforeRequest,
            setHeaders(new Headers(storefront ? catalogHeaders(codes) : [])),
            setHeaders(headers),
          ],
        },
        redirect: "error",
        retry: 0,
        timeout: flags.timeout,
      },
      store: codes.storeView,
    } as const;

    let config: CommerceGraphQLConfig = { ...base, flavor: "saas" };

    if (instance.type === "paas") {
      config = {
        ...base,
        auth: await this.readCredentials(instance, headers),
        flavor: "paas",
      };
    } else if (flags.admin) {
      config = {
        ...base,
        auth: await this.readCredentials(instance, headers),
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
              ["Token", describeToken(headers, config)],
              ["Body", `${Buffer.byteLength(JSON.stringify(request))} bytes`],
              ...catalogHeaders(storefront ? codes : {}),
              ...(flags.paginate
                ? [["Pages", "every page, from currentPage 1"] as const]
                : []),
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

    if (flags.paginate) {
      return await this.executePages(client, request, tokenSource(headers));
    }

    const result = await this.execute(client, request, {
      token: tokenSource(headers),
    });
    const response = {
      data: result.data,
      ...(result.extensions && { extensions: result.extensions }),
    };

    this.output.print(JSON.stringify(response, null, 2));
    return { body: response, status: result.status };
  }

  /**
   * Checks `--website` and `--store`, which only the storefront API of a SaaS instance takes, and
   * fills in the codes of the store view's store and website that the user didn't give, from the
   * instance's REST lists.
   *
   * @param storefront - Whether the request goes to the storefront API of a SaaS instance.
   * @param instance - The instance the request goes to.
   * @param headers - The headers of `--header`, whose Authorization the lists are read with.
   *
   * @returns The codes of the store view, its store and its website.
   * @throws A {@link CommandError} `invalid-input` If `--website` or `--store` is given for another
   * API, or the instance has no such store view.
   */
  private async readStoreCodes(
    storefront: boolean,
    instance: ResolvedInstance,
    headers: Headers,
  ) {
    const { flags } = this;
    const codes = {
      store: flags.store,
      storeView: flags["store-view"],
      website: flags.website,
    };

    for (const input of ["website", "store"] as const) {
      const value = flags[input];

      if (!storefront && value !== undefined) {
        throw new CommandError({
          code: "invalid-input",
          details: { input, value },
          exit: "usage",
          message: `--${input} is for the storefront API of a SaaS instance, so it can't go with --admin or a PaaS instance.`,
        });
      }
    }

    const given = Object.values(codes).filter((code) => code !== undefined);

    if (!storefront || given.length === 0 || given.length === 3) {
      return codes;
    }

    const client = new AdobeCommerceHttpClient({
      auth: await this.readCredentials(instance, headers),
      config: { baseUrl: instance.baseUrl, flavor: "saas" },
      fetchOptions: {
        hooks: createRequestHooks(this.diagnostics),
        redirect: "error",
        throwHttpErrors: false,
        timeout: flags.timeout,
      },
    });

    return await inferStoreCodes(client, codes, {
      diagnostics: this.diagnostics,
      token: tokenSource(headers),
    });
  }

  /**
   * Sends a GraphQL request and reads a successful answer.
   *
   * @param client - The client of the API.
   * @param request - The document, its variables and the operation.
   * @param options - Whether an answer with GraphQL errors prints on stdout, which a page after
   * the first doesn't, so the output is never one page of a list, and where the token came from.
   *
   * @throws A {@link CommandError} When Commerce didn't answer, answered with an HTTP error or
   * something else than GraphQL, or answered with GraphQL errors.
   */
  private async execute(
    client: AdobeCommerceGraphQLClient,
    request: GraphQLRequest,
    {
      printErrors = true,
      token,
    }: { printErrors?: boolean; token: TokenSource },
  ) {
    let result: Awaited<ReturnType<AdobeCommerceGraphQLClient["execute"]>>;

    try {
      result = await client.execute(request);
    } catch (error) {
      throw unreachable(error, {
        mayHaveChanged: MUTATION.test(request.query),
      });
    }

    if (!result.ok) {
      throw this.reportFailure(result.error, { printErrors, token });
    }

    return result;
  }

  /**
   * Gets every page of the first paged list in the answer, setting `$currentPage` from 1 to the
   * list's `page_info.total_pages`, and prints the first page's answer with every item. A spinner
   * names the page from the second one on.
   *
   * @param client - The client of the API.
   * @param request - The document, its variables and the operation.
   * @param token - Where the token came from.
   *
   * @returns The status of the first page and the answer with every item.
   * @throws A {@link CommandError} `invalid-input` If the first answer has no paged list,
   * `too-many-pages` If it has more than {@link MAX_PAGES} pages, or the error of a page that
   * failed, with the items fetched before it.
   */
  private async executePages(
    client: AdobeCommerceGraphQLClient,
    request: GraphQLRequest,
    token: TokenSource,
  ) {
    const page = (currentPage: number) =>
      this.execute(
        client,
        { ...request, variables: { ...request.variables, currentPage } },
        { printErrors: currentPage === 1, token },
      );
    const first = await page(1);
    const list = findPagedList(first.data);

    if (list === undefined) {
      throw new CommandError({
        code: "invalid-input",
        details: { input: "paginate", value: true },
        exit: "usage",
        hint: "Select page_info { total_pages } next to the list's items.",
        message:
          "--paginate found no list with items and page_info { total_pages } in the answer.",
      });
    }

    if (list.totalPages > MAX_PAGES) {
      throw tooManyPages(list.totalPages);
    }

    const items = [...list.items];

    if (list.totalPages > 1) {
      await this.output.spinner("Reading page 2", async (phase) => {
        for (let current = 2; current <= list.totalPages; current += 1) {
          phase(`Reading page ${current}`);

          let result: Awaited<ReturnType<typeof page>>;

          try {
            // biome-ignore lint/performance/noAwaitInLoops: Each page waits for the one before, which says whether there is another.
            result = await page(current);
          } catch (error) {
            throw error instanceof CommandError
              ? pageFailed(error, { page: current, rowsFetched: items.length })
              : error;
          }

          const next = findPagedList(result.data);

          if (next === undefined || next.items.length === 0) {
            return;
          }

          items.push(...next.items);
        }
      });
    }

    const response = {
      data: withItems(first.data, list.path, items),
      ...(first.extensions && { extensions: first.extensions }),
    };

    this.output.print(JSON.stringify(response, null, 2));
    return { body: response, status: first.status };
  }

  /**
   * The error of a request that failed. A response with GraphQL errors prints on stdout first,
   * since its partial data is part of the result, unless `printErrors` is false.
   *
   * @param error - Why the request failed.
   * @param options - Whether a response with GraphQL errors prints on stdout, and where the token
   * came from.
   */
  private reportFailure(
    error: CommerceGraphQLError,
    { printErrors, token }: { printErrors: boolean; token: TokenSource },
  ) {
    const { body, code, errors, status } = error;

    if (code === "HTTP") {
      return requestFailed({ body, status, token });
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

    if (printErrors) {
      this.output.print(JSON.stringify(body, null, 2));
    }

    return new CommandError({
      code: "graphql-error",
      details: {
        body,
        service: { code, message: error.message, name: "Commerce" },
        status,
      },
      exit: code === "NOT_FOUND" ? "not-found" : "failed",
      possibleCauses: refusalCauses(CODE_REFUSALS.get(code), token),
      message: `Commerce answered with ${errors.length === 1 ? "a GraphQL error" : `${errors.length} GraphQL errors`}.`,
      rows: errors.map(({ message }) => ["Commerce", message] as const),
    });
  }
}
