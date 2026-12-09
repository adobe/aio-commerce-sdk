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

import { writeAioConfig } from "@adobe/aio-cli-lib-commerce/project";
import { createTempAioConfig } from "@adobe/aio-cli-lib-commerce/testing";
import { delay, HttpResponse, http } from "msw";
import { describe, expect, onTestFinished, test } from "vitest";

import Http from "#commands/api/http";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  commerce,
  ORG_ID,
  PAAS_URL,
  SAAS_URL,
  setupCommerceTest,
  TOKEN,
  UNSAVED_URL,
} from "#test/setup/commerce";

const context = setupCommerceTest();

/** Answers every request under `url` with `response`. */
function serve(url: string, response: () => Response) {
  commerce.use(http.all(`${url}*`, response));
}

describe("commerce api http", () => {
  test.each([
    {
      argv: [
        "GET",
        "products/MB01",
        "--instance",
        PAAS_URL,
        "--store-view",
        "default",
      ],
      store: null,
      url: `${PAAS_URL}/rest/default/V1/products/MB01`,
    },
    {
      argv: [
        "GET",
        "/V1/products/MB01",
        "--instance",
        SAAS_URL,
        "--store-view",
        "default",
      ],
      store: "default",
      url: `${SAAS_URL}/V1/products/MB01`,
    },
  ])(
    "sends the request to the REST API of $url with aio's token",
    async ({ argv, store, url }) => {
      serve(url, () => HttpResponse.json({ sku: "MB01" }));

      const run = await runJson(Http, argv);

      expect(run.exitCode).toBe(0);
      expect(run.json).toStrictEqual({ body: { sku: "MB01" }, status: 200 });

      const [request] = context.requests;
      expect(request?.url).toBe(url);
      expect(request?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
      expect(request?.headers.get("x-api-key")).toBe("aio-cli-console-auth");
      expect(request?.headers.get("store")).toBe(store);
    },
  );

  test.each([
    {
      kind: "JSON",
      response: () => HttpResponse.json({ items: [1], total_count: 1 }),
      stdout: '{\n  "items": [\n    1\n  ],\n  "total_count": 1\n}\n',
    },
    {
      kind: "text",
      response: () => HttpResponse.text("plain\ntext\n"),
      stdout: "plain\ntext\n",
    },
  ])(
    "prints a $kind body on stdout, JSON indented and text as Commerce sent it",
    async ({ response, stdout }) => {
      serve(PAAS_URL, response);

      const run = await runCommand(Http, [
        "GET",
        "store/storeConfigs",
        "-i",
        PAAS_URL,
      ]);

      expect(run.exitCode).toBe(0);
      expect(run.stdout).toBe(stdout);
    },
  );

  test("sends --data from a file as JSON, with the --header values", async () => {
    const file = join(context.folder, "order.json");
    await writeFile(file, '{"entity":{"sku":"MB01"}}');
    serve(PAAS_URL, () => HttpResponse.json({ id: 1 }));

    const run = await runJson(Http, [
      "post",
      "orders",
      "--data",
      `@${file}`,
      "-H",
      "X-Request-Id: 42",
      "-i",
      PAAS_URL,
    ]);

    expect(run.exitCode).toBe(0);

    const [request] = context.requests;
    expect(request?.method).toBe("POST");
    expect(request?.headers.get("content-type")).toBe("application/json");
    expect(request?.headers.get("x-request-id")).toBe("42");
    expect(await request?.text()).toBe('{"entity":{"sku":"MB01"}}');
  });

  test.each([
    { local: PAAS_URL, saved: `${PAAS_URL}-saved`, url: PAAS_URL },
    { local: undefined, saved: `${PAAS_URL}-saved`, url: `${PAAS_URL}-saved` },
  ])(
    "uses the instance this project selects, else the saved default: $url",
    async ({ local, saved, url }) => {
      await context.aioConfig.write({
        commerce: { instance: { baseUrl: saved, orgId: ORG_ID, type: "paas" } },
      });

      if (local !== undefined) {
        await writeAioConfig(context.folder, "commerce.instance", {
          baseUrl: local,
          orgId: ORG_ID,
          type: "paas",
        });
      }

      serve(url, () => HttpResponse.json([]));

      const run = await runJson(Http, ["GET", "orders"]);

      expect(run.exitCode).toBe(0);
      expect(context.requests.map(({ url: sent }) => sent)).toStrictEqual([
        `${url}/rest/all/V1/orders`,
      ]);
    },
  );

  test.each([
    { argv: ["GET", "orders"], code: "missing-input" },
    {
      argv: ["GET", "https://evil.example.com/x", "-i", PAAS_URL],
      code: "invalid-input",
    },
    { argv: ["GET", "../../admin", "-i", PAAS_URL], code: "invalid-input" },
    {
      argv: ["GET", "%2e%2e/%2e%2e/admin", "-i", PAAS_URL],
      code: "invalid-input",
    },
    {
      argv: ["GET", "orders", "--data", "{}", "-i", PAAS_URL],
      code: "invalid-input",
    },
    {
      argv: ["GET", "orders", "-H", "no-colon", "-i", PAAS_URL],
      code: "invalid-input",
    },
  ])(
    "refuses $argv with $code and exit 2, before any request",
    async ({ argv, code }) => {
      const run = await runJson(Http, argv);

      expect(run.exitCode).toBe(2);
      expect(run.json).toMatchObject({ error: { code } });
      expect(context.requests).toStrictEqual([]);
    },
  );

  test.each([{ flags: [] }, { flags: ["--dry-run"] }])(
    "refuses to send aio's login to a PaaS URL that isn't saved, before any request: $flags",
    async ({ flags }) => {
      const run = await runJson(Http, [
        "GET",
        "orders",
        "-i",
        UNSAVED_URL,
        ...flags,
      ]);

      expect(run.exitCode).toBe(2);
      expect(run.json).toMatchObject({
        error: {
          code: "instance-not-saved",
          details: { baseUrl: UNSAVED_URL },
        },
      });
      expect(context.requests).toStrictEqual([]);
    },
  );

  test("names a different possible cause for a 401 when the token comes from --header", async () => {
    serve(PAAS_URL, () =>
      HttpResponse.json({ message: "Unauthorized" }, { status: 401 }),
    );

    const login = await runJson(Http, ["GET", "orders", "-i", PAAS_URL]);
    const header = await runJson(Http, [
      "GET",
      "orders",
      "-i",
      PAAS_URL,
      "-H",
      "Authorization: Bearer own",
    ]);

    expect(header.json.error.possibleCauses).toHaveLength(1);
    expect(header.json.error.possibleCauses).not.toStrictEqual(
      login.json.error.possibleCauses,
    );
  });

  test("sends the Authorization of --header to a PaaS URL that isn't saved, without aio's login", async () => {
    const loggedOut = await createTempAioConfig({
      login: false,
      org: { code: ORG_ID },
    });

    onTestFinished(loggedOut.cleanup);
    serve(UNSAVED_URL, () => HttpResponse.json([]));

    const run = await runJson(Http, [
      "GET",
      "orders",
      "-i",
      UNSAVED_URL,
      "-H",
      "Authorization: Bearer own",
    ]);

    expect(run.exitCode).toBe(0);

    const [request] = context.requests;
    expect(request?.headers.get("authorization")).toBe("Bearer own");
    expect(request?.headers.get("x-api-key")).toBeNull();
  });

  test.each([
    { causes: 0, exitCode: 3, retries: undefined, status: 404 },
    { causes: 1, exitCode: 1, retries: undefined, status: 401 },
    { causes: 1, exitCode: 1, retries: undefined, status: 403 },
    // A GET is retried on 503, so the error comes from the last response.
    { causes: 0, exitCode: 1, retries: 2, status: 503 },
  ])(
    "fails with commerce-request-failed and exit $exitCode on HTTP $status, with Commerce's message",
    async ({ causes, exitCode, retries, status }) => {
      const body = {
        message: 'The "%1" product doesn\'t exist.',
        parameters: ["MB01"],
      };
      serve(PAAS_URL, () => HttpResponse.json(body, { status }));

      const run = await runJson(Http, ["GET", "products/MB01", "-i", PAAS_URL]);

      expect(run.exitCode).toBe(exitCode);
      expect(run.json).toMatchObject({
        error: {
          code: "commerce-request-failed",
          details: {
            body,
            service: {
              code: String(status),
              message: 'The "MB01" product doesn\'t exist.',
            },
            status,
          },
        },
      });
      expect(run.json.error.details.retries).toBe(retries);
      expect(run.json.error.possibleCauses ?? []).toHaveLength(causes);
    },
  );

  test.each([
    { method: "GET", requests: 2, exitCode: 0 },
    { method: "POST", requests: 1, exitCode: 1 },
  ])(
    "$method is sent $requests time(s) when Commerce answers 503 first",
    async ({ method, requests, exitCode }) => {
      let answered = 0;
      serve(PAAS_URL, () => {
        answered += 1;
        return answered === 1
          ? new HttpResponse(null, { status: 503 })
          : HttpResponse.json({});
      });

      const run = await runJson(Http, [method, "orders", "-i", PAAS_URL]);

      expect(run.exitCode).toBe(exitCode);
      expect(context.requests).toHaveLength(requests);
    },
  );

  test.each([
    { path: "products?searchCriteria[pageSize]=2", pageSize: "2", pages: 2 },
    { path: "products", pageSize: "100", pages: 1 },
  ])(
    "--paginate gets $pages page(s) of $path and prints one list",
    async ({ path, pageSize, pages }) => {
      const skus = ["MB01", "MB02", "MB03"];
      commerce.use(
        http.get(`${PAAS_URL}/rest/all/V1/products`, ({ request }) => {
          const query = new URL(request.url).searchParams;
          const size = Number(query.get("searchCriteria[pageSize]"));
          const page = Number(query.get("searchCriteria[currentPage]"));
          const items = skus
            .slice((page - 1) * size, page * size)
            .map((sku) => ({ sku }));

          return HttpResponse.json({ items, total_count: skus.length });
        }),
      );

      const run = await runJson(Http, [
        "GET",
        path,
        "-i",
        PAAS_URL,
        "--paginate",
      ]);

      expect(run.exitCode).toBe(0);
      expect(run.json).toStrictEqual({
        body: {
          items: skus.map((sku) => ({ sku })),
          total_count: skus.length,
        },
        status: 200,
      });
      expect(
        context.requests.map(({ url }) => {
          const query = new URL(url).searchParams;
          return [
            query.get("searchCriteria[currentPage]"),
            query.get("searchCriteria[pageSize]"),
          ];
        }),
      ).toStrictEqual(
        Array.from({ length: pages }, (_, index) => [
          String(index + 1),
          pageSize,
        ]),
      );
    },
  );

  test("--paginate reports the page that failed, its possible causes and the items fetched before it", async () => {
    commerce.use(
      http.get(`${PAAS_URL}/rest/all/V1/products`, ({ request }) => {
        const page = new URL(request.url).searchParams.get(
          "searchCriteria[currentPage]",
        );

        return page === "1"
          ? HttpResponse.json({
              items: [{ sku: "MB01" }, { sku: "MB02" }],
              total_count: 3,
            })
          : HttpResponse.json({ message: "Denied." }, { status: 401 });
      }),
    );

    const run = await runJson(Http, [
      "GET",
      "products?searchCriteria[pageSize]=2",
      "-i",
      PAAS_URL,
      "--paginate",
    ]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({
      error: {
        code: "commerce-request-failed",
        details: { page: 2, rowsFetched: 2, status: 401 },
      },
    });
    expect(run.json.error.possibleCauses).toHaveLength(1);
  });

  test("--paginate refuses a list of more than 1000 pages after the first", async () => {
    serve(PAAS_URL, () =>
      HttpResponse.json({ items: [{ sku: "MB01" }], total_count: 1001 }),
    );

    const run = await runJson(Http, [
      "GET",
      "products?searchCriteria[pageSize]=1",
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

  test("refuses --paginate on a method other than GET before any request", async () => {
    const run = await runJson(Http, [
      "POST",
      "products",
      "-i",
      PAAS_URL,
      "--paginate",
    ]);

    expect(run.exitCode).toBe(2);
    expect(run.json).toMatchObject({
      error: { code: "invalid-input", details: { input: "paginate" } },
    });
    expect(context.requests).toStrictEqual([]);
  });

  test("gives up after the --timeout duration without an answer", async () => {
    commerce.use(
      http.all(`${PAAS_URL}*`, async () => {
        await delay(2000);
        return HttpResponse.json({});
      }),
    );

    const run = await runJson(Http, [
      "POST",
      "orders",
      "-i",
      PAAS_URL,
      "--timeout",
      "1s",
    ]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({ error: { code: "commerce-unreachable" } });
  });

  test("doesn't follow a redirect, so the token stays with the instance", async () => {
    serve(PAAS_URL, () =>
      HttpResponse.redirect("https://elsewhere.example.com/login", 302),
    );

    const run = await runJson(Http, ["POST", "orders", "-i", PAAS_URL]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({ error: { code: "commerce-unreachable" } });
    expect(
      context.requests.map(({ url }) => new URL(url).origin),
    ).toStrictEqual([PAAS_URL]);
  });

  test("--dry-run sends nothing and names the request", async () => {
    const run = await runJson(Http, [
      "DELETE",
      "products/MB01",
      "-i",
      PAAS_URL,
      "--dry-run",
    ]);

    expect(run.exitCode).toBe(0);
    expect(run.json).toMatchObject({
      changes: [
        {
          action: "send",
          rows: expect.arrayContaining([
            ["Method", "DELETE"],
            ["URL", `${PAAS_URL}/rest/all/V1/products/MB01`],
          ]),
        },
      ],
      dryRun: true,
      target: { instance: { baseUrl: PAAS_URL, type: "paas" }, org: ORG_ID },
    });
    expect(context.requests).toStrictEqual([]);
  });
});
