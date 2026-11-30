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

import {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "#lib/api-client";
import { apiServer } from "#test/setup/api";

import type { Options } from "ky";
import type { HttpResponseResolver } from "msw";

export const BASE_URL = "https://service.example.com";

export const AUTH = {
  getToken: async () => "user-token",
  orgId: "ims-org-id",
};

/** Creates an instance client for a PaaS instance at `https://commerce.example.com`. */
export function createInstanceClient(fetchOptions?: Options) {
  return createCamsInstanceApiClient({
    auth: AUTH,
    config: {
      baseUrl: BASE_URL,
      commerceInstance: {
        baseUrl: "https://commerce.example.com",
        env: "paas",
      },
    },
    fetchOptions,
  });
}

/** Creates a workspace client. */
export function createWorkspaceClient() {
  return createCamsWorkspaceApiClient({
    auth: AUTH,
    config: { baseUrl: BASE_URL },
  });
}

/** What the service received. */
type ReceivedRequest = {
  body: string;
  headers: Headers;
  method: string;
  path: string;
};

/**
 * Answers every request with the resolver and records each request in order.
 * @param respond - Builds the answer.
 */
export function serve(respond: HttpResponseResolver) {
  const received: ReceivedRequest[] = [];
  apiServer.use(
    http.all(`${BASE_URL}/*`, async (info) => {
      const { request } = info;
      const url = new URL(request.url);
      received.push({
        body: await request.clone().text(),
        headers: request.headers,
        method: request.method,
        path: url.pathname + url.search,
      });

      return respond(info);
    }),
  );

  return received;
}

/** Answers every request with the JSON body and status, and records each request. */
export function serveJson(body: unknown, status = 200) {
  return serve(() => HttpResponse.json(body as object, { status }));
}

/** Answers every request with an empty 204, and records each request. */
export function serveNoContent() {
  return serve(() => new HttpResponse(null, { status: 204 }));
}

/**
 * A problem of CAMS itself, as Spring renders an `ApiException`: `application/problem+json` with
 * the `code` and the extra properties at the top level.
 */
export function problem(status: number, body: Record<string, unknown>) {
  return new HttpResponse(
    JSON.stringify({ status, title: "Error", type: "about:blank", ...body }),
    { headers: { "Content-Type": "application/problem+json" }, status },
  );
}

/** An error of the app that CAMS passes through as `application/json`, with its `code` and `message`. */
export function appError(status: number, body: Record<string, unknown>) {
  return HttpResponse.json(body, { status });
}

/**
 * Answers the requests to one route with the answers in order, repeating the last one, and records
 * how many requests it got.
 */
export function serveInOrder(
  method: "get" | "post" | "delete",
  path: string,
  answers: (() => Response)[],
) {
  const calls = { count: 0 };
  apiServer.use(
    http[method](`${BASE_URL}${path}`, () => {
      const answer = answers[Math.min(calls.count, answers.length - 1)];
      calls.count += 1;
      return answer();
    }),
  );

  return calls;
}
