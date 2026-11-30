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

import { HttpResponse, http } from "msw";
import { describe, expect, test } from "vitest";

import { CamsHttpClient } from "#lib/http-client";
import { AUTH, BASE_URL, serve } from "#test/fixtures/clients";
import { apiServer, setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

describe("CamsHttpClient", () => {
  test("sends the requests to the production host when the config names no base URL", async () => {
    apiServer.use(
      http.get("https://app-management.api.commerce.adobe.com/ping", () =>
        HttpResponse.json({ pong: true }),
      ),
    );

    await expect(
      new CamsHttpClient({ auth: AUTH }).get("ping").json(),
    ).resolves.toEqual({ pong: true });
  });

  test("sends a fresh user token, the IMS organization id and the fetch options with every request", async () => {
    const received = serve(() => HttpResponse.json({}));
    const tokens = ["first", "second"];

    const client = new CamsHttpClient({
      auth: { getToken: async () => tokens.shift() ?? "", orgId: "ims-org-id" },
      config: { baseUrl: BASE_URL },
      fetchOptions: { headers: { "x-extra": "1" } },
    });
    await client.get("ping");
    await client.get("ping");

    expect(received.map((r) => r.headers.get("authorization"))).toEqual([
      "Bearer first",
      "Bearer second",
    ]);
    expect(received[0]?.headers.get("x-org-id")).toBe("ims-org-id");
    expect(received[0]?.headers.get("x-extra")).toBe("1");
    expect(received[0]?.headers.has("x-ac-url")).toBe(false);
    expect(received[0]?.headers.has("x-ac-env")).toBe(false);
  });

  test("sends the configured Commerce instance alongside the request headers", async () => {
    const received = serve(() => HttpResponse.json({}));
    const client = new CamsHttpClient({
      auth: AUTH,
      config: {
        baseUrl: BASE_URL,
        commerceInstance: {
          baseUrl: "https://commerce.example.com",
          env: "saas",
        },
      },
    });

    await client.get("ping", { headers: { "x-extra": "preserved" } });

    expect(received[0]?.headers.get("x-ac-url")).toBe(
      "https://commerce.example.com",
    );
    expect(received[0]?.headers.get("x-ac-env")).toBe("saas");
    expect(received[0]?.headers.get("x-extra")).toBe("preserved");
  });

  test("fails once, without sending the request, when the token cannot be read", async () => {
    const received = serve(() => HttpResponse.json({}));
    const cause = new Error("The token was refused");
    let reads = 0;
    const client = new CamsHttpClient({
      auth: {
        getToken: () => {
          reads += 1;
          return Promise.reject(cause);
        },
        orgId: "ims-org-id",
      },
      config: { baseUrl: BASE_URL },
    });

    await expect(client.get("ping")).rejects.toMatchObject({
      cause,
      message: "The token was refused",
      retryable: false,
    });
    expect(received).toEqual([]);
    expect(reads).toBe(1);
  });

  test.each([
    ["a 503 without a retryable flag", 3, 503, {}],
    ["a 502 that CAMS marks as not retryable", 1, 502, { retryable: false }],
    ["a 409 that CAMS marks as retryable", 1, 409, { retryable: true }],
  ])(
    "sends a GET answered with %s %i times",
    async (_, requests, status, body) => {
      const received = serve(() =>
        HttpResponse.json({ code: "any", ...body }, { status }),
      );
      const client = new CamsHttpClient({
        auth: AUTH,
        config: { baseUrl: BASE_URL },
        fetchOptions: { retry: { delay: () => 0 } },
      });

      await expect(client.get("ping")).rejects.toMatchObject({
        response: { status },
      });
      expect(received).toHaveLength(requests);
    },
  );
});
