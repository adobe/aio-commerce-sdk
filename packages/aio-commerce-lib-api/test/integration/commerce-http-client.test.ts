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
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";

import { AdobeCommerceHttpClient } from "#index";

import type { CommerceHttpClientParams } from "#index";

const auth = getForwardedImsAuthProvider({
  from: "getter",
  getHeaders: () => ({ Authorization: "Bearer token1", "x-api-key": "key1" }),
});

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());

test.each<{ params: CommerceHttpClientParams; url: string }>([
  {
    params: {
      auth,
      config: {
        baseUrl: "https://shop.example.com",
        flavor: "paas",
        storeViewCode: "default",
      },
    },
    url: "https://shop.example.com/rest/default/V1/",
  },
  {
    params: {
      auth,
      config: {
        baseUrl: "https://na1.api.commerce.adobe.com/tenant1",
        flavor: "saas",
      },
    },
    url: "https://na1.api.commerce.adobe.com/tenant1/V1/",
  },
])(
  "url is the root that request paths resolve against: $url",
  async ({ params, url }) => {
    const client = new AdobeCommerceHttpClient(params);
    const requested: string[] = [];

    server.use(
      http.get(`${url}products/MB01`, ({ request }) => {
        requested.push(request.url);
        return HttpResponse.json({});
      }),
    );

    await client.get("products/MB01");

    expect(client.url).toBe(url);
    expect(requested).toStrictEqual([`${url}products/MB01`]);
  },
);
