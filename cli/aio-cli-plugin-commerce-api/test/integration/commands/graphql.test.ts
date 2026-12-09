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

import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { HttpResponse, http } from "msw";
import { describe, expect, test } from "vitest";

import GraphQL from "#commands/api/graphql/index";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  commerce,
  PAAS_URL,
  SAAS_URL,
  setupCommerceTest,
  TOKEN,
} from "#test/setup/commerce";

const context = setupCommerceTest();
const QUERY = "{ storeConfig { store_code } }";

/** Answers every POST to `url` with `response`. */
function serve(url: string, response: () => Response) {
  commerce.use(http.post(url, response));
}

/**
 * Answers the SaaS instance's REST lists of store views, stores and websites: one website, whose
 * default store has two store views, `french` its default.
 */
function serveStores() {
  const lists = {
    storeGroups: [
      { code: "main_website_store", default_store_id: 2, id: 1, website_id: 1 },
    ],
    storeViews: [
      { code: "default", id: 1, store_group_id: 1, website_id: 1 },
      { code: "french", id: 2, store_group_id: 1, website_id: 1 },
    ],
    websites: [{ code: "base", default_group_id: 1, id: 1 }],
  };

  for (const [name, list] of Object.entries(lists)) {
    commerce.use(
      http.get(`${SAAS_URL}/V1/store/${name}`, () => HttpResponse.json(list)),
    );
  }
}

/** Answers the paged products query with one item on page 1, of `totalPages`, and an error after. */
function servePagedProducts(totalPages: number) {
  commerce.use(
    http.post(`${PAAS_URL}/graphql`, async ({ request }) => {
      const { variables } = (await request.json()) as {
        variables: { currentPage: number };
      };

      return variables.currentPage === 1
        ? HttpResponse.json({
            data: {
              products: {
                items: [{ sku: "MB01" }],
                page_info: { total_pages: totalPages },
              },
            },
          })
        : HttpResponse.json({ data: null, errors: [{ message: "Gone." }] });
    }),
  );
}

const PAGED_QUERY =
  "query ($currentPage: Int) { products(currentPage: $currentPage) { items { sku } page_info { total_pages } } }";

describe("commerce api graphql", () => {
  test.each([
    {
      argv: [
        "-i",
        SAAS_URL,
        "--store",
        "main_website_store",
        "--website",
        "base",
      ],
      authorization: null,
      url: `${SAAS_URL}/graphql`,
    },
    {
      argv: ["-i", SAAS_URL, "--admin"],
      authorization: `Bearer ${TOKEN}`,
      url: `${SAAS_URL}/admin/graphql`,
    },
    {
      argv: ["-i", PAAS_URL],
      authorization: `Bearer ${TOKEN}`,
      url: `${PAAS_URL}/graphql`,
    },
  ])("sends $argv to $url", async ({ argv, authorization, url }) => {
    serve(url, () =>
      HttpResponse.json({ data: { storeConfig: { store_code: "default" } } }),
    );

    const run = await runJson(GraphQL, [
      QUERY,
      "--store-view",
      "default",
      ...argv,
    ]);

    expect(run.exitCode).toBe(0);
    expect(run.json).toStrictEqual({
      body: { data: { storeConfig: { store_code: "default" } } },
      status: 200,
    });

    const [request] = context.requests;
    expect(request?.headers.get("authorization")).toBe(authorization);
    expect(request?.headers.get("store")).toBe("default");
    expect(await request?.json()).toStrictEqual({ query: QUERY });
  });

  test("sends a JSON body from a file as it is", async () => {
    const body = {
      operationName: "Product",
      query: "query Product($sku: String) { x }",
      variables: { sku: "MB01" },
    };
    const file = join(context.folder, "request.json");
    await writeFile(file, JSON.stringify(body));
    serve(`${PAAS_URL}/graphql`, () => HttpResponse.json({ data: { x: 1 } }));

    const run = await runJson(GraphQL, [`@${file}`, "-i", PAAS_URL]);

    expect(run.exitCode).toBe(0);
    expect(await context.requests[0]?.json()).toStrictEqual(body);
  });

  test.each([
    {
      name: "a document file",
      request: "query Product($sku: String) { x }",
      variables: { sku: "MB01" },
    },
    {
      name: "a JSON body, overriding its values",
      request: JSON.stringify({
        query: "query Product($sku: String, $page: Int) { x }",
        variables: { page: 2, sku: "MB01" },
      }),
      variables: { page: 2, sku: "MB02" },
    },
  ])(
    "sends --variables from a file with $name",
    async ({ request, variables }) => {
      const requestFile = join(context.folder, "request.graphql");
      const variablesFile = join(context.folder, "variables.json");
      await writeFile(requestFile, request);
      await writeFile(variablesFile, JSON.stringify({ sku: variables.sku }));
      serve(`${PAAS_URL}/graphql`, () => HttpResponse.json({ data: { x: 1 } }));

      const run = await runJson(GraphQL, [
        `@${requestFile}`,
        "--variables",
        `@${variablesFile}`,
        "-i",
        PAAS_URL,
      ]);

      expect(run.exitCode).toBe(0);
      expect(await context.requests[0]?.json()).toMatchObject({ variables });
    },
  );

  test.each(["[1]", "sku=MB01"])(
    "refuses --variables %s, which isn't a JSON object, before any request",
    async (value) => {
      const run = await runJson(GraphQL, [
        QUERY,
        "--variables",
        value,
        "-i",
        PAAS_URL,
      ]);

      expect(run.exitCode).toBe(2);
      expect(run.json).toMatchObject({
        error: { code: "invalid-input", details: { input: "variables" } },
      });
      expect(context.requests).toStrictEqual([]);
    },
  );

  test("sends --field values as JSON, a file's text or a string, over --variables", async () => {
    const note = join(context.folder, "note.txt");
    await writeFile(note, "Gift wrap");
    serve(`${PAAS_URL}/graphql`, () => HttpResponse.json({ data: { x: 1 } }));

    const run = await runJson(GraphQL, [
      QUERY,
      "--variables",
      '{"sku":"MB00","keep":1}',
      "-F",
      "sku=MB01",
      "-F",
      "pageSize=20",
      "-F",
      "inStock=true",
      "-F",
      `note=@${note}`,
      "-i",
      PAAS_URL,
    ]);

    expect(run.exitCode).toBe(0);
    expect(await context.requests[0]?.json()).toMatchObject({
      variables: {
        inStock: true,
        keep: 1,
        note: "Gift wrap",
        pageSize: 20,
        sku: "MB01",
      },
    });
  });

  test("refuses a --field without NAME=VALUE before any request", async () => {
    const run = await runJson(GraphQL, [QUERY, "-F", "sku", "-i", PAAS_URL]);

    expect(run.exitCode).toBe(2);
    expect(run.json).toMatchObject({
      error: { code: "invalid-input", details: { input: "field" } },
    });
    expect(context.requests).toStrictEqual([]);
  });

  test("--operation replaces the operationName of a JSON body", async () => {
    const body = JSON.stringify({
      operationName: "A",
      query: "query A { x } query B { y }",
    });
    serve(`${PAAS_URL}/graphql`, () => HttpResponse.json({ data: { y: 1 } }));

    const run = await runJson(GraphQL, [
      body,
      "--operation",
      "B",
      "-i",
      PAAS_URL,
    ]);

    expect(run.exitCode).toBe(0);
    expect(await context.requests[0]?.json()).toMatchObject({
      operationName: "B",
    });
  });

  test("a --header replaces the header the command sets, Authorization included", async () => {
    serve(`${PAAS_URL}/graphql`, () => HttpResponse.json({ data: { x: 1 } }));

    const run = await runJson(GraphQL, [
      QUERY,
      "-H",
      "Authorization: Bearer customer-token",
      "-i",
      PAAS_URL,
    ]);

    expect(run.exitCode).toBe(0);
    expect(context.requests[0]?.headers.get("authorization")).toBe(
      "Bearer customer-token",
    );
  });

  test("--paginate sets $currentPage up to total_pages and prints every item", async () => {
    const query =
      "query ($currentPage: Int) { products(currentPage: $currentPage) { items { sku } page_info { total_pages } } }";
    commerce.use(
      http.post(`${PAAS_URL}/graphql`, async ({ request }) => {
        const { variables } = (await request.json()) as {
          variables: { currentPage: number };
        };

        return HttpResponse.json({
          data: {
            products: {
              items: [{ sku: `MB0${variables.currentPage}` }],
              page_info: { total_pages: 3 },
            },
          },
        });
      }),
    );

    const run = await runJson(GraphQL, [query, "-i", PAAS_URL, "--paginate"]);

    expect(run.exitCode).toBe(0);
    expect(run.json).toStrictEqual({
      body: {
        data: {
          products: {
            items: [{ sku: "MB01" }, { sku: "MB02" }, { sku: "MB03" }],
            page_info: { total_pages: 3 },
          },
        },
      },
      status: 200,
    });
    expect(context.requests).toHaveLength(3);
  });

  test("--paginate fails with the error of the second page and the items before it", async () => {
    servePagedProducts(3);

    const run = await runJson(GraphQL, [
      PAGED_QUERY,
      "-i",
      PAAS_URL,
      "--paginate",
    ]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({
      error: { code: "graphql-error", details: { page: 2, rowsFetched: 1 } },
    });
    expect(context.requests).toHaveLength(2);
  });

  test("--paginate refuses a list of more than 1000 pages after the first page", async () => {
    servePagedProducts(1001);

    const run = await runJson(GraphQL, [
      PAGED_QUERY,
      "-i",
      PAAS_URL,
      "--paginate",
    ]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({
      error: { code: "too-many-pages", details: { pages: 1001 } },
    });
    expect(context.requests).toHaveLength(1);
  });

  test("refuses --paginate for a document without $currentPage before any request", async () => {
    const run = await runJson(GraphQL, [QUERY, "-i", PAAS_URL, "--paginate"]);

    expect(run.exitCode).toBe(2);
    expect(run.json).toMatchObject({
      error: { code: "invalid-input", details: { input: "paginate" } },
    });
    expect(context.requests).toStrictEqual([]);
  });

  test("prints a response with GraphQL errors on stdout and exits with 1", async () => {
    const body = {
      data: { customer: null },
      errors: [
        {
          extensions: { category: "graphql-authorization" },
          message: "Not allowed.",
        },
      ],
    };
    serve(`${PAAS_URL}/graphql`, () => HttpResponse.json(body));

    const run = await runCommand(GraphQL, [QUERY, "-i", PAAS_URL]);
    const json = await runJson(GraphQL, [QUERY, "-i", PAAS_URL]);

    expect(run.exitCode).toBe(1);
    expect(JSON.parse(run.stdout)).toStrictEqual(body);
    expect(json.json).toMatchObject({
      error: {
        code: "graphql-error",
        details: { body, service: { code: "UNAUTHORIZED" } },
        possibleCauses: [expect.any(String)],
      },
    });
  });

  test.each([
    {
      code: "commerce-request-failed",
      exitCode: 3,
      response: () => new HttpResponse("Not found", { status: 404 }),
    },
    {
      code: "invalid-graphql-response",
      exitCode: 1,
      response: () => HttpResponse.html("<html>Sign in</html>"),
    },
  ])(
    "fails with $code when the answer isn't a GraphQL response",
    async ({ code, exitCode, response }) => {
      serve(`${PAAS_URL}/graphql`, response);

      const run = await runJson(GraphQL, [QUERY, "-i", PAAS_URL]);

      expect(run.exitCode).toBe(exitCode);
      expect(run.json).toMatchObject({ error: { code } });
    },
  );

  test.each([
    { argv: ["-i", PAAS_URL, "--admin"], input: "admin" },
    { argv: ["-i", PAAS_URL, "--website", "base"], input: "website" },
    {
      argv: ["-i", SAAS_URL, "--admin", "--store", "main_website_store"],
      input: "store",
    },
  ])(
    "refuses --$input for $argv before any request",
    async ({ argv, input }) => {
      const run = await runJson(GraphQL, [QUERY, ...argv]);

      expect(run.exitCode).toBe(2);
      expect(run.json).toMatchObject({
        error: { code: "invalid-input", details: { input } },
      });
      expect(context.requests).toStrictEqual([]);
    },
  );

  test.each([
    {
      argv: ["--store-view", "default"],
      headers: {
        store: "main_website_store",
        view: "default",
        website: "base",
      },
      lists: ["storeViews", "storeGroups", "websites"],
    },
    {
      argv: ["--store-view", "default", "--website", "other"],
      headers: {
        store: "main_website_store",
        view: "default",
        website: "other",
      },
      lists: ["storeViews", "storeGroups"],
    },
    {
      argv: ["--store", "main_website_store"],
      headers: { store: "main_website_store", view: "french", website: "base" },
      lists: ["storeViews", "storeGroups", "websites"],
    },
    {
      argv: ["--website", "base"],
      headers: { store: "main_website_store", view: "french", website: "base" },
      lists: ["storeViews", "storeGroups", "websites"],
    },
    {
      argv: ["--store", "main_website_store", "--website", "other"],
      headers: {
        store: "main_website_store",
        view: "french",
        website: "other",
      },
      lists: ["storeViews", "storeGroups"],
    },
  ])(
    "$argv on a SaaS storefront reads $lists and sends the Catalog Service headers",
    async ({ argv, headers, lists }) => {
      serveStores();
      serve(`${SAAS_URL}/graphql`, () => HttpResponse.json({ data: { x: 1 } }));

      const run = await runJson(GraphQL, [QUERY, "-i", SAAS_URL, ...argv]);

      expect(run.exitCode).toBe(0);
      expect(
        context.requests
          .filter(({ method }) => method === "GET")
          .map(({ url }) => new URL(url).pathname.split("/").at(-1))
          .sort(),
      ).toStrictEqual([...lists].sort());

      const graphql = context.requests.find(({ method }) => method === "POST");
      expect({
        store: graphql?.headers.get("store"),
        storeCode: graphql?.headers.get("magento-store-code"),
        storeViewCode: graphql?.headers.get("magento-store-view-code"),
        websiteCode: graphql?.headers.get("magento-website-code"),
      }).toStrictEqual({
        store: headers.view,
        storeCode: headers.store,
        storeViewCode: headers.view,
        websiteCode: headers.website,
      });
    },
  );

  test.each([
    { flag: "--store-view", input: "store-view" },
    { flag: "--store", input: "store" },
    { flag: "--website", input: "website" },
  ])(
    "refuses a $flag the SaaS instance doesn't have",
    async ({ flag, input }) => {
      serveStores();

      const run = await runJson(GraphQL, [
        QUERY,
        "-i",
        SAAS_URL,
        flag,
        "missing",
      ]);

      expect(run.exitCode).toBe(2);
      expect(run.json).toMatchObject({
        error: { code: "invalid-input", details: { input } },
      });
      expect(context.requests.some(({ method }) => method === "POST")).toBe(
        false,
      );
    },
  );

  test("fails as an unexpected error when a store list isn't one", async () => {
    serveStores();
    commerce.use(
      http.get(`${SAAS_URL}/V1/store/storeViews`, () =>
        HttpResponse.json({ items: [] }),
      ),
    );

    const run = await runJson(GraphQL, [
      QUERY,
      "-i",
      SAAS_URL,
      "--store-view",
      "default",
    ]);

    expect(run.exitCode).toBe(1);
    expect(run.json.error.code).toBe("unexpected-error");
    expect(context.requests.some(({ method }) => method === "POST")).toBe(
      false,
    );
  });

  test("--dry-run sends nothing and names the endpoint", async () => {
    const run = await runJson(GraphQL, [
      QUERY,
      "-i",
      SAAS_URL,
      "--admin",
      "--dry-run",
    ]);

    expect(run.exitCode).toBe(0);
    expect(run.json).toMatchObject({
      changes: [
        {
          rows: expect.arrayContaining([["URL", `${SAAS_URL}/admin/graphql`]]),
        },
      ],
      dryRun: true,
    });
    expect(context.requests).toStrictEqual([]);
  });
});
