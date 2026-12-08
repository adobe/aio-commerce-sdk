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
import { HttpResponse, http } from "msw";
import { describe, expect, test } from "vitest";

import Http from "#commands/http";
import { runCommand, runJson } from "#test/fixtures/run-command";
import {
  commerce,
  ORG_ID,
  PAAS_URL,
  SAAS_URL,
  setupCommerceTest,
  TOKEN,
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
        "--store",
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
        "--store",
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

  test("prints the body on stdout as Commerce sent it", async () => {
    serve(PAAS_URL, () => HttpResponse.text("plain\ntext\n"));

    const run = await runCommand(Http, [
      "GET",
      "store/storeConfigs",
      "-i",
      PAAS_URL,
    ]);

    expect(run.exitCode).toBe(0);
    expect(run.stdout).toBe("plain\ntext\n");
  });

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
    "uses the instance this folder's .aio selects, else the saved default: $url",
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

  test.each([
    { exitCode: 3, status: 404 },
    { exitCode: 1, status: 403 },
    // A GET is retried on 503, so the error comes from the last response.
    { exitCode: 1, status: 503 },
  ])(
    "fails with commerce-request-failed and exit $exitCode on HTTP $status, with Commerce's message",
    async ({ exitCode, status }) => {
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
