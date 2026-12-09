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

import { getForwardedImsAuthProvider } from "@adobe/aio-commerce-lib-auth";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";

import { AdobeCommerceGraphQLClient, CommerceGraphQLError } from "#index";

import type { CommerceGraphQLConfig } from "#index";

const SAAS_URL = "https://na1.api.commerce.adobe.com/tenant1";
const PAAS_URL = "https://shop.example.com";
const QUERY = "{ storeConfig { store_code } }";

const auth = getForwardedImsAuthProvider({
  from: "getter",
  getHeaders: () => ({ Authorization: "Bearer token1", "x-api-key": "key1" }),
});

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());

/** Answers every POST to `url` with `response`, and keeps the requests it got. */
function answer(url: string, response: () => Response) {
  const requests: Request[] = [];

  server.use(
    http.post(url, ({ request }) => {
      requests.push(request.clone());
      return response();
    }),
  );

  return requests;
}

describe("AdobeCommerceGraphQLClient", () => {
  test.each<{
    name: string;
    config: CommerceGraphQLConfig;
    url: string;
    authorization: string | null;
  }>([
    {
      authorization: null,
      config: { baseUrl: SAAS_URL, flavor: "saas", store: "default" },
      name: "the SaaS storefront without credentials",
      url: `${SAAS_URL}/graphql`,
    },
    {
      authorization: "Bearer token1",
      config: {
        auth,
        baseUrl: SAAS_URL,
        endpoint: "admin",
        flavor: "saas",
        store: "default",
      },
      name: "the SaaS Admin GraphQL API with the IMS token",
      url: `${SAAS_URL}/admin/graphql`,
    },
    {
      authorization: "Bearer token1",
      config: {
        auth,
        baseUrl: `${PAAS_URL}/`,
        flavor: "paas",
        store: "default",
      },
      name: "a PaaS instance with the IMS token",
      url: `${PAAS_URL}/graphql`,
    },
  ])("sends to $url", async ({ config, url, authorization }) => {
    const requests = answer(url, () =>
      HttpResponse.json({ data: { storeConfig: { store_code: "default" } } }),
    );

    const result = await new AdobeCommerceGraphQLClient(config).execute({
      query: QUERY,
      variables: { id: 1 },
    });

    expect(result).toStrictEqual({
      data: { storeConfig: { store_code: "default" } },
      extensions: undefined,
      ok: true,
      status: 200,
    });

    const [request] = requests;
    expect(request?.headers.get("authorization")).toBe(authorization);
    expect(request?.headers.get("store")).toBe("default");
    expect(await request?.json()).toStrictEqual({
      query: QUERY,
      variables: { id: 1 },
    });
  });

  test("fails with the code of the first error's category, and keeps the partial data", async () => {
    const body = {
      data: { customer: null },
      errors: [
        {
          extensions: { category: "graphql-authorization" },
          message: "The current customer isn't authorized.",
        },
      ],
    };

    answer(`${PAAS_URL}/graphql`, () => HttpResponse.json(body));

    const result = await new AdobeCommerceGraphQLClient({
      baseUrl: PAAS_URL,
      flavor: "paas",
    }).execute({ query: QUERY });

    expect(result).toMatchObject({ ok: false, status: 200 });
    expect(!result.ok && result.error).toMatchObject({
      body,
      code: "UNAUTHORIZED",
      data: { customer: null },
      errors: body.errors,
      status: 200,
    });
  });

  test.each([
    {
      extensions: { code: "GRAPHQL_VALIDATION_FAILED" },
      code: "INVALID_INPUT",
    },
    { extensions: { classification: "NOT_FOUND" }, code: "NOT_FOUND" },
  ])(
    "fails with $code from the code or classification of an error without a category",
    async ({ extensions, code }) => {
      answer(`${SAAS_URL}/graphql`, () =>
        HttpResponse.json({
          data: null,
          errors: [{ extensions, message: "Commerce refused the query." }],
        }),
      );

      const result = await new AdobeCommerceGraphQLClient({
        baseUrl: SAAS_URL,
        flavor: "saas",
      }).execute({ query: QUERY });

      expect(!result.ok && result.error).toMatchObject({ code });
    },
  );

  test.each([
    {
      code: "HTTP",
      response: () => new HttpResponse("Bad gateway", { status: 502 }),
      status: 502,
      body: "Bad gateway",
    },
    {
      code: "INVALID_RESPONSE",
      response: () => HttpResponse.html("<html>Sign in</html>"),
      status: 200,
      body: "<html>Sign in</html>",
    },
  ])(
    "fails with $code and the body when the answer isn't a GraphQL response",
    async ({ code, response, status, body }) => {
      answer(`${PAAS_URL}/graphql`, response);

      const result = await new AdobeCommerceGraphQLClient({
        baseUrl: PAAS_URL,
        flavor: "paas",
      }).execute({ query: QUERY });

      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toBeInstanceOf(CommerceGraphQLError);
      expect(!result.ok && result.error).toMatchObject({ body, code, status });
    },
  );
});
