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
import {
  camsAppError,
  camsProblem,
  SAMPLE_PLAN_PREVIEW,
} from "@aio-commerce-sdk/cams-client/testing";
import { TimeoutError } from "ky";
import { delay, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

import { CamsClientError } from "#lib/errors";
import { createInstanceClient, serve, serveJson } from "#test/fixtures/clients";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();
const PARAMS = { extensionId: "ext-1" };
const encoder = new TextEncoder();

/** An answer whose body breaks off, as when the connection drops. */
function cutOff(init: ResponseInit = {}) {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('{"id":'));
      setTimeout(() => controller.error(new Error("Connection reset")), 10);
    },
  });

  // msw fails the read only when `Content-Length` promises more bytes and the stream errors after
  // the headers went out.
  return new HttpResponse(body, {
    ...init,
    headers: { "Content-Length": "100", "Content-Type": "application/json" },
  });
}

describe("a call of the API client", () => {
  test("refuses invalid parameters without sending a request", async () => {
    const received = serveJson(SAMPLE_PLAN_PREVIEW);

    await expect(
      client.previewUpgrade({ extensionId: "" }),
    ).rejects.toBeInstanceOf(CommerceSdkValidationError);
    expect(received).toEqual([]);
  });

  test("returns a refusal that is an outcome of the call", async () => {
    serve(() =>
      camsProblem("already-current", {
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
    serve(() => camsAppError("unreadable-state", { message: "Unreadable" }));

    const call = client.previewUpgrade(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      code: "unreadable-state",
      status: 409,
      message: "Unreadable",
      origin: "app",
    });
  });

  test("throws an error that tells what CAMS answered to which request", async () => {
    serve(() =>
      camsProblem(
        "commerce-access-denied",
        { detail: "No access to the instance." },
        403,
      ),
    );

    const call = client.previewUpgrade(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      code: "commerce-access-denied",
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

    await expect(client.previewUpgrade(PARAMS)).rejects.toThrow(
      "503 Service Unavailable",
    );
  });

  test("rejects an answer that does not have the expected shape", async () => {
    serveJson({ ...SAMPLE_PLAN_PREVIEW, plan: { operation: "upgrade" } });

    const call = client.previewUpgrade(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      cause: expect.any(CommerceSdkValidationError),
      retryable: false,
    });
  });

  test("rejects an answer that is not JSON", async () => {
    serve(() => new HttpResponse("<html>"));

    const call = client.previewUpgrade(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      cause: expect.any(SyntaxError),
      retryable: false,
    });
  });

  test("rejects a cut-off answer as retryable", async () => {
    serve(() => cutOff());

    const call = client.getExtensionById(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      retryable: true,
      status: undefined,
    });
  });

  test("words an error answer whose body cannot be read with its status", async () => {
    serve(() => cutOff({ status: 503, statusText: "Service Unavailable" }));

    const call = client.previewUpgrade(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      message: expect.stringContaining("503 Service Unavailable"),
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

    const call = client.previewUpgrade(PARAMS);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      cause: expect.any(TypeError),
      retryable: true,
    });
  });

  test("waits 60 seconds for an answer, then fails with a retryable timeout", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      serve(async () => {
        await delay("infinite");
        return HttpResponse.json(SAMPLE_PLAN_PREVIEW);
      });
      const call = client.previewUpgrade(PARAMS);
      let failed = false;
      call.catch(() => {
        failed = true;
      });

      await vi.advanceTimersByTimeAsync(59_999);
      expect(failed).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      await expect(call).rejects.toBeInstanceOf(CamsClientError);
      await expect(call).rejects.toMatchObject({
        cause: expect.any(TimeoutError),
        retryable: true,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
