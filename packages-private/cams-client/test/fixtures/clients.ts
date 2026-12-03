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

import { createCamsHandler } from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";

import {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "#lib/api-client";
import { apiServer } from "#test/setup/api";

import type { Options } from "ky";
import type { HttpResponseResolver, JsonBodyType } from "msw";

/** The base URL of the fake service. */
export const BASE_URL = "https://service.example.com";

/** A request the service received. */
type ReceivedRequest = {
  method: string;

  /** The path with the query string, without the base URL. */
  path: string;
  headers: Headers;
  body: string;
};

/** A user token and organization the clients send. */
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

/** Creates a workspace client, without a Commerce instance. */
export function createWorkspaceClient() {
  return createCamsWorkspaceApiClient({
    auth: AUTH,
    config: { baseUrl: BASE_URL },
  });
}

/**
 * Answers the requests with `answers` in order, each once, and every request after them with the
 * last one.
 *
 * @param answers - The resolvers that build the answers.
 * @returns The requests the service received, in order.
 */
export function serve(...answers: HttpResponseResolver[]) {
  const received: ReceivedRequest[] = [];
  apiServer.events.on("request:start", async ({ request }) => {
    const url = new URL(request.url);
    const entry = {
      body: "",
      headers: request.headers,
      method: request.method,
      path: url.pathname + url.search,
    };

    // msw doesn't await its listeners, so the entry goes in first to keep the requests in order.
    received.push(entry);
    entry.body = await request.clone().text();
  });
  apiServer.use(
    ...answers.map((answer, index) =>
      createCamsHandler("all", "/*", answer, {
        baseUrl: BASE_URL,
        once: index < answers.length - 1,
      }),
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
