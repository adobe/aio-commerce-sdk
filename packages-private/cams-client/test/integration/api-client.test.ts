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

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import { delay, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

import { getExtensionById } from "#api/extensions/endpoints";
import { getWorkspaceExtension } from "#api/workspaces/endpoints";
import {
  createCustomCamsInstanceApiClient,
  createCustomCamsWorkspaceApiClient,
} from "#lib/api-client";
import { CamsClientError, CamsConflictError } from "#lib/errors";
import {
  AUTH,
  appError,
  BASE_URL,
  createInstanceClient,
  problem,
  serve,
  serveJson,
} from "#test/fixtures/clients";
import { EXTENSION, PLAN_PREVIEW } from "#test/fixtures/responses";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();
const PARAMS = { extensionId: "ext-1" };
const encoder = new TextEncoder();

/**
 * An answer whose body breaks off, as when the connection drops. msw fails the read only when
 * `Content-Length` promises more bytes and the stream errors after the headers went out.
 */
function cutOff(init: ResponseInit = {}) {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('{"id":'));
      setTimeout(() => controller.error(new Error("Connection reset")), 10);
    },
  });

  return new HttpResponse(body, {
    ...init,
    headers: { "Content-Length": "100", "Content-Type": "application/json" },
  });
}

/** The error a call rejects with. */
async function failureOf(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    return error as CamsClientError;
  }

  throw new Error("Expected the call to fail");
}

describe("a call of the API client", () => {
  test("refuses invalid parameters without sending a request", async () => {
    const received = serveJson(PLAN_PREVIEW);

    await expect(
      client.previewUpgrade({ extensionId: "" }),
    ).rejects.toBeInstanceOf(CommerceSdkValidationError);
    expect(received).toEqual([]);
  });

  test("returns a refusal that is an outcome of the call", async () => {
    serve(() =>
      problem(409, {
        code: "already-current",
        detail: "The app is up to date.",
        retryable: false,
      }),
    );

    await expect(client.previewUpgrade(PARAMS)).resolves.toEqual({
      kind: "already-current",
      message: "The app is up to date.",
    });
  });

  test("throws a conflict error for a 409 that is not an outcome of the call", async () => {
    serve(() =>
      appError(409, { code: "unreadable-state", message: "Unreadable" }),
    );

    const error = await failureOf(client.previewUpgrade(PARAMS));

    expect(error).toBeInstanceOf(CamsConflictError);
    expect(error).toMatchObject({
      code: "unreadable-state",
      message: "Unreadable",
      origin: "app",
    });
  });

  test("throws an error that tells what CAMS answered to which request", async () => {
    serve(() =>
      problem(403, {
        code: "commerce-access-denied",
        detail: "No access to the instance.",
      }),
    );

    const error = await failureOf(client.previewUpgrade(PARAMS));

    expect(error).toBeInstanceOf(CamsClientError);
    expect(error).not.toBeInstanceOf(CamsConflictError);
    expect(error).toMatchObject({
      code: "commerce-access-denied",
      commerceEnv: "paas",
      message: "No access to the instance.",
      origin: "service",
      request: {
        method: "POST",
        path: "/v1/extensions/ext-1/upgrades/preview",
      },
      retryable: false,
      status: 403,
    });
  });

  test("words an error answer without a message with its status", async () => {
    serve(() =>
      HttpResponse.json({}, { status: 503, statusText: "Service Unavailable" }),
    );

    const error = await failureOf(client.previewUpgrade(PARAMS));

    expect(error.message).toBe(
      "The Commerce App Management Service answered with HTTP 503 Service Unavailable",
    );
  });

  test("rejects an answer that does not have the expected shape", async () => {
    serveJson({ ...PLAN_PREVIEW, plan: { operation: "upgrade" } });

    await expect(client.previewUpgrade(PARAMS)).rejects.toMatchObject({
      message: "The Commerce App Management Service sent an unexpected answer",
      retryable: false,
    });
  });

  test("rejects an answer that is not JSON", async () => {
    serve(() => new HttpResponse("<html>"));

    await expect(client.previewUpgrade(PARAMS)).rejects.toThrow(
      "The Commerce App Management Service sent an answer that is not JSON",
    );
  });

  test("rejects a cut-off answer as retryable", async () => {
    serve(() => cutOff());

    await expect(client.getExtensionById(PARAMS)).rejects.toMatchObject({
      constructor: CamsClientError,
      message: "The answer of the Commerce App Management Service was cut off",
      retryable: true,
    });
  });

  test("words an error answer whose body cannot be read with its status", async () => {
    serve(() => cutOff({ status: 503, statusText: "Service Unavailable" }));

    await expect(client.previewUpgrade(PARAMS)).rejects.toMatchObject({
      constructor: CamsClientError,
      message:
        "The Commerce App Management Service answered with HTTP 503 Service Unavailable",
      retryable: true,
      status: 503,
    });
  });

  test("stops with the reason of the signal when it aborts during the request", async () => {
    const controller = new AbortController();
    const reason = new Error("Stopped");
    const received = serve(async () => {
      controller.abort(reason);
      await delay("infinite");
      return HttpResponse.json({ id: "ext-1" });
    });

    await expect(
      client.getExtensionById(PARAMS, { signal: controller.signal }),
    ).rejects.toBe(reason);
    expect(received).toHaveLength(1);
  });

  test("fails with a retryable error when CAMS cannot be reached", async () => {
    serve(() => HttpResponse.error());

    const error = await failureOf(client.previewUpgrade(PARAMS));

    expect(error).toBeInstanceOf(CamsClientError);
    expect(error).toMatchObject({
      message: "The Commerce App Management Service could not be reached",
      retryable: true,
    });
  });

  test("waits 60 seconds for an answer, then fails with a retryable timeout", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      serve(async () => {
        await delay("infinite");
        return HttpResponse.json(PLAN_PREVIEW);
      });
      let failure: CamsClientError | undefined;
      const call = failureOf(client.previewUpgrade(PARAMS)).then((error) => {
        failure = error;
      });

      await vi.advanceTimersByTimeAsync(59_999);
      expect(failure).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await call;

      expect(failure).toBeInstanceOf(CamsClientError);
      expect(failure).toMatchObject({
        message:
          "The Commerce App Management Service did not answer within 60 seconds",
        retryable: true,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("custom clients", () => {
  test("call the given functions with their HTTP client", async () => {
    serve(({ request }) =>
      HttpResponse.json(
        request.url.includes("/workspaces/") ? [EXTENSION] : EXTENSION,
      ),
    );
    const instanceClient = createCustomCamsInstanceApiClient(
      {
        auth: AUTH,
        config: {
          baseUrl: BASE_URL,
          commerceInstance: {
            baseUrl: "https://commerce.example.com",
            env: "paas",
          },
        },
      },
      { getExtensionById },
    );
    const workspaceClient = createCustomCamsWorkspaceApiClient(
      { auth: AUTH, config: { baseUrl: BASE_URL } },
      { getWorkspaceExtension },
    );

    await expect(instanceClient.getExtensionById(PARAMS)).resolves.toEqual(
      EXTENSION,
    );
    await expect(
      workspaceClient.getWorkspaceExtension({ workspaceId: "ws-1" }),
    ).resolves.toEqual({
      currentStatus: "INSTALLED",
      id: "ext-1",
      scope: EXTENSION.scope,
    });
  });
});
