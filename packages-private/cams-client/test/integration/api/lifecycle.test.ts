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

import { HttpResponse } from "msw";
import { describe, expect, test } from "vitest";

import {
  createInstanceClient,
  serve,
  serveJson,
  serveNoContent,
} from "#test/fixtures/clients";
import {
  EXTENSION,
  LEGACY_RUN,
  PLAN_PREVIEW,
  RUN,
  VALIDATION,
} from "#test/fixtures/responses";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();

describe.each([
  {
    getRun: client.getInstallationRun,
    path: "/v1/extensions/e%2F1/installation",
    preview: client.previewInstallation,
    start: client.startInstallation,
    syncName: "syncInstallationRun",
    syncRun: client.syncInstallationRun,
  },
  {
    getRun: client.getUninstallationRun,
    path: "/v1/extensions/e%2F1/uninstallation",
    preview: client.previewUninstallation,
    start: client.startUninstallation,
    syncName: "syncUninstallationRun",
    syncRun: client.syncUninstallationRun,
  },
] as const)(
  "the lifecycle routes under $path",
  ({ getRun, path, preview, start, syncName, syncRun }) => {
    test("preview posts without a body and returns the plan with its validation", async () => {
      const received = serveJson(PLAN_PREVIEW);

      await expect(preview({ extensionId: "e/1" })).resolves.toEqual(
        PLAN_PREVIEW,
      );
      expect(received.request).toMatchObject({
        body: "",
        method: "POST",
        path: `${path}/preview`,
      });
      expect(received.request?.headers.get("x-ac-url")).toBe(
        "https://commerce.example.com",
      );
      expect(received.request?.headers.get("x-ac-env")).toBe("paas");
    });

    test("preview returns null for a 204", async () => {
      serveNoContent();

      await expect(preview({ extensionId: "e/1" })).resolves.toBeNull();
    });

    test("start posts the plan id and returns the run of the 202", async () => {
      const received = serveJson(RUN, 202);

      await expect(
        start({ extensionId: "e/1", planId: "plan-1" }),
      ).resolves.toEqual(RUN);
      expect(received.request).toMatchObject({ method: "POST", path });
      expect(JSON.parse(received.request?.body ?? "")).toEqual({
        planId: "plan-1",
      });
      expect(received.request?.headers.get("x-ac-env")).toBe("paas");
    });

    test("sync posts without a body to the run", async () => {
      const received = serveJson(LEGACY_RUN);

      await expect(
        syncRun({ extensionId: "e/1", runId: "r/1" }),
      ).resolves.toEqual(LEGACY_RUN);
      expect(received.request).toMatchObject({
        body: "",
        method: "POST",
        path: `${path}/r%2F1/sync`,
      });
      expect(received.request?.headers.get("x-ac-url")).toBe(
        "https://commerce.example.com",
      );
    });

    test("sync is not retried, even when the client retries POST requests", async () => {
      let requests = 0;
      serve(() => {
        requests += 1;
        return HttpResponse.json({}, { status: 502 });
      });
      const retryingClient = createInstanceClient({
        retry: { delay: () => 0, limit: 2, methods: ["post"] },
      });

      await expect(
        retryingClient[syncName]({ extensionId: "e/1", runId: "r/1" }),
      ).rejects.toMatchObject({ status: 502 });
      expect(requests).toBe(1);
    });

    test("get reads the run without syncing it", async () => {
      const received = serveJson(RUN);

      await expect(
        getRun({ extensionId: "e/1", runId: "r/1" }),
      ).resolves.toEqual(RUN);
      expect(received.request).toMatchObject({
        method: "GET",
        path: `${path}/r%2F1`,
      });
      expect(received.request?.headers.get("x-ac-env")).toBe("paas");
    });

    test.each([
      ["an unknown status", { ...RUN, status: "done" }],
      ["no id", { ...RUN, id: undefined }],
      [
        "a step without a name",
        { ...RUN, step: { ...RUN.step, name: undefined } },
      ],
      ["an error without a key", { ...RUN, error: { message: "Failed" } }],
    ])("rejects a run with %s", async (_, run) => {
      serveJson(run);

      await expect(
        getRun({ extensionId: "e/1", runId: "r/1" }),
      ).rejects.toThrow("unexpected answer");
    });
  },
);

describe("previewInstallation", () => {
  test("returns the validation of an app without plans", async () => {
    serveJson(VALIDATION);

    await expect(
      client.previewInstallation({ extensionId: "ext-1" }),
    ).resolves.toEqual(VALIDATION);
  });

  test("rejects a validation without its summary", async () => {
    serveJson({ ...VALIDATION, summary: undefined });

    await expect(
      client.previewInstallation({ extensionId: "ext-1" }),
    ).rejects.toThrow("unexpected answer");
  });
});

describe("previewUninstallation", () => {
  test("rejects a validation without a plan", async () => {
    serveJson(VALIDATION);

    await expect(
      client.previewUninstallation({ extensionId: "ext-1" }),
    ).rejects.toThrow("unexpected answer");
  });
});

describe("startInstallationWithoutPlan", () => {
  test("posts without a body and returns the run of a 202", async () => {
    const received = serveJson({ installation: LEGACY_RUN }, 202);

    await expect(
      client.startInstallationWithoutPlan({ extensionId: "ext-1" }),
    ).resolves.toEqual({ installation: LEGACY_RUN });
    expect(received.request).toMatchObject({
      body: "",
      method: "POST",
      path: "/v1/extensions/ext-1/installation",
    });
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });

  test("returns the installed extension of a 200", async () => {
    serveJson(EXTENSION);

    await expect(
      client.startInstallationWithoutPlan({ extensionId: "ext-1" }),
    ).resolves.toEqual(EXTENSION);
  });
});

describe("startUninstallationWithoutPlan", () => {
  test("posts without a body and returns the run of a 202", async () => {
    const received = serveJson({ uninstallation: LEGACY_RUN }, 202);

    await expect(
      client.startUninstallationWithoutPlan({ extensionId: "ext-1" }),
    ).resolves.toEqual({ uninstallation: LEGACY_RUN });
    expect(received.request).toMatchObject({
      body: "",
      method: "POST",
      path: "/v1/extensions/ext-1/uninstallation",
    });
    expect(received.request?.headers.get("x-ac-url")).toBe(
      "https://commerce.example.com",
    );
  });

  test("returns the uninstalled extension of a 200", async () => {
    const answer = {
      extension: { ...EXTENSION, currentStatus: "UNINSTALLED" },
    };
    serveJson(answer);

    await expect(
      client.startUninstallationWithoutPlan({ extensionId: "ext-1" }),
    ).resolves.toEqual(answer);
  });

  test("rejects a 202 without the run", async () => {
    serveJson({ installation: LEGACY_RUN }, 202);

    await expect(
      client.startUninstallationWithoutPlan({ extensionId: "ext-1" }),
    ).rejects.toThrow("unexpected answer");
  });
});
