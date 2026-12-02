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
import type { HttpResponseResolver, JsonBodyType } from "msw";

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
 * Answers the requests with `answers` in order, each once, and every request after them with the
 * last one. Records each request in order.
 *
 * @param answers - The resolvers that build the answers.
 */
export function serve(...answers: HttpResponseResolver[]) {
  const received: ReceivedRequest[] = [];
  apiServer.use(
    ...answers.map((respond, index) =>
      http.all(
        `${BASE_URL}/*`,
        async (info) => {
          const { request } = info;
          const url = new URL(request.url);
          received.push({
            body: await request.clone().text(),
            headers: request.headers,
            method: request.method,
            path: url.pathname + url.search,
          });

          return respond(info);
        },
        { once: index < answers.length - 1 },
      ),
    ),
  );

  return received;
}

/** Answers every request with the JSON body and status, and records each request. */
export function serveJson(body: JsonBodyType, status = 200) {
  return serve(() => HttpResponse.json(body, { status }));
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
