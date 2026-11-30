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
import { TimeoutError } from "ky";
import { delay, HttpResponse, http } from "msw";
import { describe, expect, test } from "vitest";

import { getExtensionById } from "#api/extensions/endpoints";
import { getWorkspaceExtension } from "#api/workspaces/endpoints";
import {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
  createCustomCamsInstanceApiClient,
  createCustomCamsWorkspaceApiClient,
} from "#lib/api-client";
import { CamsClientError, CamsConflictError } from "#lib/errors";
import { apiServer, setupApiTestLifecycle } from "#test/setup/api";

import type { Options } from "ky";
import type { CommerceInstance } from "#lib/http-client";

const BASE_URL = "https://service.example.com";
const EXTENSIONS = `${BASE_URL}/v1/extensions`;
const WORKSPACE_EXTENSIONS = `${BASE_URL}/v1/workspaces/:workspaceId/extensions`;
const UPGRADES = `${EXTENSIONS}/ext-1/upgrades`;
const UPGRADE_PREVIEW = `${UPGRADES}/preview`;
const STATUS_URL = `${UPGRADES}/run-1/sync`;

const ORG_ID = "ims-org-id";
const RUNNING = { id: "run-1", status: "in-progress" };
const IDS = { extensionId: "ext-1", runId: "run-1" };
const COMMERCE_INSTANCE = {
  baseUrl: "https://commerce.example.com",
  env: "paas",
} satisfies CommerceInstance;
const CLIENT_PARAMS = {
  auth: { getToken: async () => "user-token", orgId: ORG_ID },
  config: { baseUrl: BASE_URL },
};

setupApiTestLifecycle();

function createClient(
  fetchOptions?: Options,
  commerceInstance: CommerceInstance = COMMERCE_INSTANCE,
) {
  return createCamsInstanceApiClient({
    ...CLIENT_PARAMS,
    config: { ...CLIENT_PARAMS.config, commerceInstance },
    fetchOptions,
  });
}

function createWorkspaceClient(fetchOptions?: Options) {
  return createCamsWorkspaceApiClient({ ...CLIENT_PARAMS, fetchOptions });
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

describe("getWorkspaceExtension", () => {
  const WORKSPACE = { workspaceId: "ws/1" };

  test("looks the workspace up by its id and returns the first extension", async () => {
    let workspaceId: string | readonly string[] | undefined;
    apiServer.use(
      http.get(WORKSPACE_EXTENSIONS, ({ params }) => {
        ({ workspaceId } = params);
        return HttpResponse.json([{ id: "ext-1" }, { id: "ext-2" }]);
      }),
    );

    const extension =
      await createWorkspaceClient().getWorkspaceExtension(WORKSPACE);

    expect(extension).toMatchObject({ id: "ext-1" });
    expect(workspaceId).toBe("ws/1");
  });

  test("returns only the id and the scope of the extension", async () => {
    apiServer.use(
      http.get(WORKSPACE_EXTENSIONS, () =>
        HttpResponse.json([
          {
            currentStatus: "INSTALLED",
            id: "ext-1",
            scope: { commerceId: "commerce-1" },
            title: "My App",
          },
        ]),
      ),
    );

    await expect(
      createWorkspaceClient().getWorkspaceExtension(WORKSPACE),
    ).resolves.toEqual({ id: "ext-1", scope: { commerceId: "commerce-1" } });
  });

  test("returns null when the workspace has no extension", async () => {
    apiServer.use(http.get(WORKSPACE_EXTENSIONS, () => HttpResponse.json([])));

    await expect(
      createWorkspaceClient().getWorkspaceExtension(WORKSPACE),
    ).resolves.toBeNull();
  });
});

describe("the Commerce instance", () => {
  const LEGACY_COMMERCE_ID = Buffer.from(
    "https://commerce.example.com/env/paas",
  ).toString("base64url");

  /** Answers the lookup with the extension and records the headers of the plan request. */
  function serve(extension: object) {
    const seen = { headers: new Headers(), lookupHeaders: new Headers() };
    apiServer.use(
      http.get(WORKSPACE_EXTENSIONS, ({ request }) => {
        seen.lookupHeaders = request.headers;
        return HttpResponse.json([extension]);
      }),
      http.post(UPGRADE_PREVIEW, ({ request }) => {
        seen.headers = request.headers;
        return HttpResponse.json({
          plan: { id: "p", issues: [], operation: "upgrade" },
        });
      }),
    );

    return seen;
  }

  test("is named only in requests from the instance client", async () => {
    const seen = serve({
      id: "ext-1",
    });
    const client = createClient(undefined, {
      baseUrl: "https://commerce.example.com",
      env: "paas",
    });

    const workspaceClient = createWorkspaceClient();
    await workspaceClient.getWorkspaceExtension({ workspaceId: "ws-1" });
    await client.previewUpgrade({ extensionId: "ext-1" });
    await workspaceClient.getWorkspaceExtension({ workspaceId: "ws-1" });

    expect(seen.headers.get("x-ac-url")).toBe("https://commerce.example.com");
    expect(seen.headers.get("x-ac-env")).toBe("paas");
    expect(seen.lookupHeaders.has("x-ac-url")).toBe(false);
    expect(seen.lookupHeaders.has("x-ac-env")).toBe(false);
  });

  test.each([
    "previewUpgrade",
    "startUpgrade",
    "syncUpgradeRun",
    "getUpgradeRun",
    "getLatestUpgradeRun",
  ] as const)(
    "uses configured Commerce data and preserves request options for %s",
    async (operation) => {
      const client = createClient(undefined, {
        baseUrl: "https://default.example.com",
        env: "paas",
      });
      const requests: Request[] = [];
      apiServer.use(
        http.all("*", ({ request }) => {
          requests.push(request);
          return HttpResponse.json(
            new URL(request.url).pathname.endsWith("/preview")
              ? { plan: { id: "plan-1", issues: [], operation: "upgrade" } }
              : RUNNING,
          );
        }),
      );

      await client[operation](
        { extensionId: "ext-1", planId: "plan-1", runId: "run-1" },
        {
          headers: new Headers({ "x-extra": "preserved" }),
        },
      );
      await client[operation]({
        extensionId: "ext-1",
        planId: "plan-1",
        runId: "run-1",
      });

      expect(requests).toHaveLength(2);
      expect(requests[0]?.headers.get("x-ac-url")).toBe(
        "https://default.example.com",
      );
      expect(requests[0]?.headers.get("x-ac-env")).toBe("paas");
      expect(requests[0]?.headers.get("x-extra")).toBe("preserved");
      expect(requests[1]?.headers.get("x-ac-url")).toBe(
        "https://default.example.com",
      );
      expect(requests[1]?.headers.get("x-ac-env")).toBe("paas");
    },
  );

  test("does not mutate client configuration from the extension response", async () => {
    const seen = serve({
      id: "ext-1",
      scope: {
        commerceBaseUrl: "https://decoded.example.com",
        commerceEnv: "saas",
        commerceId: LEGACY_COMMERCE_ID,
      },
    });
    const client = createClient(undefined, {
      baseUrl: "https://configured.example.com",
      env: "paas",
    });

    await createWorkspaceClient().getWorkspaceExtension({
      workspaceId: "ws-1",
    });
    await client.previewUpgrade({ extensionId: "ext-1" });

    expect(seen.headers.get("x-ac-url")).toBe("https://configured.example.com");
    expect(seen.headers.get("x-ac-env")).toBe("paas");
  });

  test("exposes only endpoints for each client's scope", () => {
    expect(Object.keys(createWorkspaceClient())).toEqual([
      "getWorkspaceExtension",
    ]);
    expect(Object.keys(createClient()).sort()).toEqual([
      "createAssociation",
      "deleteExtension",
      "getAllExtensions",
      "getExtensionById",
      "getInstallationRun",
      "getLatestUpgradeRun",
      "getUninstallationRun",
      "getUpgradeRun",
      "previewAssociation",
      "previewInstallation",
      "previewUninstallation",
      "previewUpgrade",
      "startInstallation",
      "startInstallationWithoutPlan",
      "startUninstallation",
      "startUninstallationWithoutPlan",
      "startUpgrade",
      "syncExtensionScopes",
      "syncInstallationRun",
      "syncUninstallationRun",
      "syncUpgradeRun",
      "updateExtension",
    ]);
  });
});

describe("previewUpgrade", () => {
  const PLAN = {
    id: "plan-1",
    issues: [],
    operation: "upgrade",
    summary: "extra",
  };

  test("posts without a body and returns the whole plan", async () => {
    let body: string | undefined;
    apiServer.use(
      http.post(UPGRADE_PREVIEW, async ({ request }) => {
        body = await request.text();
        return HttpResponse.json({ plan: PLAN, valid: true }, { status: 201 });
      }),
    );

    await expect(
      createClient().previewUpgrade({ extensionId: "ext-1" }),
    ).resolves.toEqual(PLAN);
    expect(body).toBe("");
  });

  test.each([
    ["the versions", { sourceVersion: "1.0.0", targetVersion: "2.0.0" }],
    ["no source version", { sourceVersion: null, targetVersion: "2.0.0" }],
    ["no target version", { sourceVersion: "1.0.0", targetVersion: null }],
  ])("keeps %s of the plan", async (_, versions) => {
    const plan = { ...PLAN, domains: [], ...versions };
    apiServer.use(
      http.post(UPGRADE_PREVIEW, () => HttpResponse.json({ plan })),
    );

    await expect(
      createClient().previewUpgrade({ extensionId: "ext-1" }),
    ).resolves.toEqual(plan);
  });

  test("rejects a plan with a version that is not text", async () => {
    apiServer.use(
      http.post(UPGRADE_PREVIEW, () =>
        HttpResponse.json({ plan: { ...PLAN, targetVersion: 2 } }),
      ),
    );

    await expect(
      createClient().previewUpgrade({ extensionId: "ext-1" }),
    ).rejects.toThrow("unexpected answer");
  });

  test("throws a conflict error that carries the code of a 409 answer", async () => {
    apiServer.use(
      http.post(UPGRADE_PREVIEW, () =>
        HttpResponse.json(
          { code: "in-progress", message: "Refused" },
          { status: 409 },
        ),
      ),
    );

    const error = await failureOf(
      createClient().previewUpgrade({ extensionId: "ext-1" }),
    );

    expect(error).toBeInstanceOf(CamsConflictError);
    expect(error).toMatchObject({
      code: "in-progress",
      message: expect.stringContaining("Refused"),
      retryable: false,
    });
  });

  test("tells the kind of Commerce instance a refused request was for", async () => {
    apiServer.use(
      http.post(UPGRADE_PREVIEW, () =>
        HttpResponse.json(
          { code: "commerce-access-denied", message: "Denied" },
          { status: 403 },
        ),
      ),
    );

    const error = await failureOf(
      createClient().previewUpgrade({ extensionId: "ext-1" }),
    );

    expect(error).toMatchObject({
      code: "commerce-access-denied",
      commerceEnv: "paas",
    });
  });

  test.each([
    [
      "only the old reason field",
      () => HttpResponse.json({ reason: "in-progress" }, { status: 409 }),
    ],
    ["no JSON", () => new HttpResponse("busy", { status: 409 })],
  ])(
    "throws a conflict error without a code for a 409 answer with %s",
    async (_, answer) => {
      apiServer.use(http.post(UPGRADE_PREVIEW, answer));

      const error = await failureOf(
        createClient().previewUpgrade({ extensionId: "ext-1" }),
      );

      expect(error).toBeInstanceOf(CamsConflictError);
      expect((error as CamsConflictError).code).toBeUndefined();
    },
  );
});

describe("startUpgrade", () => {
  test("starts the planned upgrade with its plan id", async () => {
    let requestBody: string | undefined;
    let requestPath: string | undefined;
    apiServer.use(
      http.post(UPGRADES, async ({ request }) => {
        requestBody = await request.text();
        requestPath = new URL(request.url).pathname;
        return HttpResponse.json(
          { ...RUNNING, activationId: "act-1", status: "pending" },
          { status: 202 },
        );
      }),
    );

    const attempt = await createClient().startUpgrade({
      extensionId: "ext-1",
      planId: "plan-1",
    });

    expect(requestPath).toBe("/v1/extensions/ext-1/upgrades");
    expect(requestBody).toBe(JSON.stringify({ planId: "plan-1" }));
    expect(attempt).toEqual({ id: "run-1", status: "pending" });
  });
});

describe("syncUpgradeRun", () => {
  test.each([true, false])(
    "does not retry fallback reads and preserves retryable=%s",
    async (retryable) => {
      let reads = 0;
      apiServer.use(
        http.post(STATUS_URL, () =>
          HttpResponse.json({ code: "attempt-not-open" }, { status: 409 }),
        ),
        http.get(`${UPGRADES}/run-1`, () => {
          reads += 1;
          return HttpResponse.json(
            { code: "upstream-app", message: "Unavailable", retryable },
            { status: 502 },
          );
        }),
      );
      const client = createClient({
        retry: { delay: () => 0, limit: 2, methods: ["get"] },
      });

      const error = await failureOf(client.syncUpgradeRun(IDS));

      expect(reads).toBe(1);
      expect(error).toBeInstanceOf(CamsClientError);
      expect(error).toMatchObject({
        code: "upstream-app",
        retryable,
        status: 502,
      });
    },
  );

  test("reads a closed attempt when syncing reports that it is not open", async () => {
    const completed = { id: "run-1", status: "succeeded" };
    let reads = 0;
    const requestHeaders: Headers[] = [];
    apiServer.use(
      http.post(STATUS_URL, ({ request }) => {
        requestHeaders.push(request.headers);
        return HttpResponse.json({ code: "attempt-not-open" }, { status: 409 });
      }),
      http.get(`${UPGRADES}/run-1`, ({ request }) => {
        requestHeaders.push(request.headers);
        reads += 1;
        return HttpResponse.json(completed);
      }),
    );

    await expect(
      createClient(undefined, {
        baseUrl: "https://commerce.example.com",
        env: "saas",
      }).syncUpgradeRun(IDS),
    ).resolves.toEqual(completed);
    expect(reads).toBe(1);
    expect(requestHeaders.map((headers) => headers.get("x-ac-url"))).toEqual([
      "https://commerce.example.com",
      "https://commerce.example.com",
    ]);
    expect(requestHeaders.map((headers) => headers.get("x-ac-env"))).toEqual([
      "saas",
      "saas",
    ]);
  });

  test("does not fall back to a read for another conflict", async () => {
    let reads = 0;
    apiServer.use(
      http.post(STATUS_URL, () =>
        HttpResponse.json({ code: "in-progress" }, { status: 409 }),
      ),
      http.get(`${UPGRADES}/run-1`, () => {
        reads += 1;
        return HttpResponse.json(RUNNING);
      }),
    );

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error).toBeInstanceOf(CamsConflictError);
    expect(error).toMatchObject({ code: "in-progress", retryable: false });
    expect(reads).toBe(0);
  });

  test("posts without a body to the encoded path and ignores fields it does not know", async () => {
    let received: { body: string; path: string } | undefined;
    apiServer.use(
      http.post(
        `${EXTENSIONS}/:extensionId/upgrades/:runId/sync`,
        async ({ request }) => {
          received = {
            body: await request.text(),
            path: new URL(request.url).pathname,
          };

          return HttpResponse.json({ ...RUNNING, step: { nested: true } });
        },
      ),
    );

    const attempt = await createClient().syncUpgradeRun({
      extensionId: "e/1",
      runId: "r/1",
    });

    expect(attempt).toEqual(RUNNING);
    expect(received).toEqual({
      body: "",
      path: "/v1/extensions/e%2F1/upgrades/r%2F1/sync",
    });
  });

  test("does not send an operation query to the upgrade sync endpoint", async () => {
    let query = "";
    apiServer.use(
      http.post(STATUS_URL, ({ request }) => {
        query = new URL(request.url).search;
        return HttpResponse.json(RUNNING);
      }),
    );

    await createClient().syncUpgradeRun(IDS);

    expect(query).toBe("");
  });

  const SUCCEEDED = {
    id: "run-1",
    result: { appVersion: "2", snapshotId: "s" },
    status: "succeeded",
  };
  const FAILED = {
    activations: { execution: "a" },
    error: { key: "K" },
    id: "run-1",
    status: "failed",
  };

  test.each([
    ["a null result on a running attempt", { ...RUNNING, result: null }],
    ["the result of a succeeded attempt", SUCCEEDED],
    ["the error of a failed attempt", FAILED],
  ])("accepts %s", async (_, body) => {
    apiServer.use(http.post(STATUS_URL, () => HttpResponse.json(body)));

    await expect(createClient().syncUpgradeRun(IDS)).resolves.toMatchObject(
      body,
    );
  });

  test.each([
    ["an unknown status", { id: "run-1", status: "done" }],
    ["an error without a key", { error: {}, id: "run-1", status: "failed" }],
    ["no id", { status: "failed" }],
  ])("rejects an answer with %s as unexpected", async (_, body) => {
    apiServer.use(http.post(STATUS_URL, () => HttpResponse.json(body)));

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error).toMatchObject({
      message: expect.stringContaining("unexpected answer"),
      retryable: false,
    });
  });

  test("rejects an answer that is not JSON", async () => {
    apiServer.use(http.post(STATUS_URL, () => new HttpResponse("<html>")));

    await expect(createClient().syncUpgradeRun(IDS)).rejects.toThrow(
      "not JSON",
    );
  });

  test.each([400, 401, 403, 404, 500, 502, 503])(
    "uses the 502/503 fallback for a %s answer without a retryable flag",
    async (status) => {
      apiServer.use(
        http.post(STATUS_URL, () =>
          HttpResponse.json({ message: "No" }, { status }),
        ),
      );

      const error = await failureOf(createClient().syncUpgradeRun(IDS));

      expect(error).not.toBeInstanceOf(CamsConflictError);
      expect(error.retryable).toBe(status === 502 || status === 503);
      expect(error.cause).toMatchObject({ response: { status } });
    },
  );

  test.each([
    [400, true],
    [503, false],
  ])(
    "uses the backend retryable flag for HTTP %s",
    async (status, retryable) => {
      apiServer.use(
        http.post(STATUS_URL, () =>
          HttpResponse.json({ message: "No", retryable }, { status }),
        ),
      );

      const error = await failureOf(createClient().syncUpgradeRun(IDS));

      expect(error.retryable).toBe(retryable);
    },
  );

  test("keeps the code and the detail of a problem answer", async () => {
    apiServer.use(
      http.post(STATUS_URL, () =>
        HttpResponse.json(
          { code: "commerce-access-denied", detail: "No access" },
          { status: 403 },
        ),
      ),
    );

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error).toMatchObject({
      code: "commerce-access-denied",
      message: "No access",
      retryable: false,
      status: 403,
    });
  });

  test("keeps the status, the code and the request of an error answer, without the host", async () => {
    apiServer.use(
      http.post(STATUS_URL, () =>
        HttpResponse.json(
          { code: "forbidden", message: "No access" },
          { status: 403 },
        ),
      ),
    );

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error).toMatchObject({
      code: "forbidden",
      message: "No access",
      request: {
        method: "POST",
        path: "/v1/extensions/ext-1/upgrades/run-1/sync",
      },
      status: 403,
    });
  });

  test("leaves the status text out of the message when the answer has none", async () => {
    const client = createClient({
      fetch: async () => new Response(null, { status: 500, statusText: "" }),
    });

    const error = await failureOf(client.syncUpgradeRun(IDS));

    expect(error.message).toBe(
      "The Commerce App Management Service answered with HTTP 500",
    );
  });

  test.each([
    [
      "JSON without a message",
      () =>
        HttpResponse.json(
          {},
          { status: 503, statusText: "Service Unavailable" },
        ),
      "The Commerce App Management Service answered with HTTP 503 Service Unavailable",
    ],
    [
      "a body that is not JSON",
      () => new HttpResponse("Gateway timed out", { status: 504 }),
      "Gateway timed out",
    ],
  ])("words an answer with %s", async (_, respond, message) => {
    apiServer.use(http.post(STATUS_URL, respond));

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error.message).toBe(message);
  });

  test("preserves a long body that is not JSON", async () => {
    apiServer.use(
      http.post(
        STATUS_URL,
        () => new HttpResponse("x".repeat(1000), { status: 500 }),
      ),
    );

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error.message).toBe("x".repeat(1000));
  });

  test("marks a network failure as retryable", async () => {
    apiServer.use(http.post(STATUS_URL, () => HttpResponse.error()));

    const error = await failureOf(createClient().syncUpgradeRun(IDS));

    expect(error).toBeInstanceOf(CamsClientError);
    expect(error.retryable).toBe(true);
  });

  test("reports a timeout with its own message, keeping the cause", async () => {
    apiServer.use(
      http.post(STATUS_URL, async () => {
        await delay(200);
        return HttpResponse.json(RUNNING);
      }),
    );

    const error = await failureOf(
      createClient({ retry: 0, timeout: 20 }).syncUpgradeRun(IDS),
    );

    expect(error).toBeInstanceOf(CamsClientError);
    expect(error.message).toBe(
      "The Commerce App Management Service did not answer within 60 seconds",
    );
    expect(error.retryable).toBe(true);
    expect(error.cause).toBeInstanceOf(TimeoutError);
  });

  test("keeps the could not be reached message for other network failures", async () => {
    apiServer.use(http.post(STATUS_URL, () => HttpResponse.error()));

    const error = await failureOf(
      createClient({ retry: 0 }).syncUpgradeRun(IDS),
    );

    expect(error.message).toBe(
      "The Commerce App Management Service could not be reached",
    );
  });

  test("does not retry the sync POST, even when the client retries POST requests", async () => {
    let requests = 0;
    apiServer.use(
      http.post(STATUS_URL, () => {
        requests += 1;
        return HttpResponse.json({}, { status: 502 });
      }),
    );
    const client = createClient({
      retry: { delay: () => 0, limit: 2, methods: ["post"] },
    });

    await failureOf(client.syncUpgradeRun(IDS));

    expect(requests).toBe(1);
  });
});

describe("getUpgradeRun", () => {
  test("reads the encoded attempt path without syncing it", async () => {
    apiServer.use(
      http.get(`${EXTENSIONS}/:extensionId/upgrades/:runId`, ({ request }) => {
        expect(new URL(request.url).pathname).toBe(
          "/v1/extensions/e%2F1/upgrades/r%2F1",
        );
        return HttpResponse.json(RUNNING);
      }),
    );

    await expect(
      createClient().getUpgradeRun({ extensionId: "e/1", runId: "r/1" }),
    ).resolves.toEqual(RUNNING);
  });
});

describe("getLatestUpgradeRun", () => {
  test.each([
    ["a single attempt", RUNNING, RUNNING, 200],
    ["no attempt", [], null, 204],
  ])("returns %s", async (_, body, expected, status) => {
    apiServer.use(
      http.get(UPGRADES, () =>
        status === 204
          ? new HttpResponse(null, { status })
          : HttpResponse.json(body, { status }),
      ),
    );

    const latest = await createClient().getLatestUpgradeRun({
      extensionId: "ext-1",
    });

    expect(latest).toEqual(expected);
  });

  test("returns null when the service responds with 204", async () => {
    apiServer.use(
      http.get(UPGRADES, () => new HttpResponse(null, { status: 204 })),
    );

    await expect(
      createClient().getLatestUpgradeRun({ extensionId: "ext-1" }),
    ).resolves.toBeNull();
  });
});

describe("parameters", () => {
  const client = createClient();
  const calls = {
    getWorkspaceExtension: () =>
      createWorkspaceClient().getWorkspaceExtension({ workspaceId: "" }),
    previewUpgrade: () => client.previewUpgrade({ extensionId: "" }),
    syncUpgradeRun: () =>
      client.syncUpgradeRun({ extensionId: "e", runId: "" }),
    getLatestUpgradeRun: () => client.getLatestUpgradeRun({ extensionId: "" }),
    getUpgradeRun: () => client.getUpgradeRun({ extensionId: "e", runId: "" }),
    startUpgrade: () =>
      client.startUpgrade({ extensionId: "", planId: "plan-1" }),
    startUpgradeWithoutPlan: () =>
      client.startUpgrade({ extensionId: "e", planId: "" }),
    getExtensionById: () => client.getExtensionById({ extensionId: "" }),
    updateExtension: () => client.updateExtension({ extensionId: "" }),
    updateExtensionWithWrongField: () =>
      client.updateExtension({
        disabled: "yes" as unknown as boolean,
        extensionId: "e",
      }),
    deleteExtension: () => client.deleteExtension({ extensionId: "" }),
    syncExtensionScopes: () => client.syncExtensionScopes({ extensionId: "" }),
    previewAssociation: () =>
      client.previewAssociation({ projectId: "", workspaceId: "w" }),
    createAssociation: () =>
      client.createAssociation({ projectId: "p", workspaceId: "" }),
    previewInstallation: () => client.previewInstallation({ extensionId: "" }),
    startInstallation: () =>
      client.startInstallation({ extensionId: "e", planId: "" }),
    startInstallationWithoutPlan: () =>
      client.startInstallationWithoutPlan({ extensionId: "" }),
    syncInstallationRun: () =>
      client.syncInstallationRun({ extensionId: "e", runId: "" }),
    getInstallationRun: () =>
      client.getInstallationRun({ extensionId: "", runId: "r" }),
    previewUninstallation: () =>
      client.previewUninstallation({ extensionId: "" }),
    startUninstallation: () =>
      client.startUninstallation({ extensionId: "", planId: "p" }),
    startUninstallationWithoutPlan: () =>
      client.startUninstallationWithoutPlan({ extensionId: "" }),
    syncUninstallationRun: () =>
      client.syncUninstallationRun({ extensionId: "", runId: "r" }),
    getUninstallationRun: () =>
      client.getUninstallationRun({ extensionId: "e", runId: "" }),
  };

  test.each(Object.keys(calls) as (keyof typeof calls)[])(
    "%s refuses invalid parameters without sending a request",
    async (name) => {
      await expect(calls[name]()).rejects.toBeInstanceOf(
        CommerceSdkValidationError,
      );
    },
  );
});

describe("unexpected answers", () => {
  const client = createClient();

  test.each([
    [
      "an extension without an id",
      () => http.get(WORKSPACE_EXTENSIONS, () => HttpResponse.json([{}])),
      () => createWorkspaceClient().getWorkspaceExtension({ workspaceId: "w" }),
    ],
    [
      "a plan without an id",
      () =>
        http.post(UPGRADE_PREVIEW, () =>
          HttpResponse.json({ plan: { operation: "upgrade" } }),
        ),
      () => client.previewUpgrade({ extensionId: "ext-1" }),
    ],
  ])("rejects %s", async (_, handler, call) => {
    apiServer.use(handler());

    await expect(call()).rejects.toThrow("unexpected answer");
  });
});

describe("custom clients", () => {
  test("an instance client binds only the given functions and sends the instance headers", async () => {
    let headers = new Headers();
    apiServer.use(
      http.get(`${EXTENSIONS}/ext-1`, ({ request }) => {
        ({ headers } = request);
        return HttpResponse.json({ id: "ext-1" });
      }),
    );
    const client = createCustomCamsInstanceApiClient(
      {
        ...CLIENT_PARAMS,
        config: {
          ...CLIENT_PARAMS.config,
          commerceInstance: COMMERCE_INSTANCE,
        },
      },
      { getExtensionById },
    );

    await expect(
      client.getExtensionById({ extensionId: "ext-1" }),
    ).resolves.toEqual({ id: "ext-1" });
    expect(Object.keys(client)).toEqual(["getExtensionById"]);
    expect(headers.get("x-ac-url")).toBe("https://commerce.example.com");
    expect(headers.get("x-ac-env")).toBe("paas");
  });

  test("a workspace client sends no instance headers and reports failures as CamsClientError", async () => {
    let headers = new Headers();
    apiServer.use(
      http.get(WORKSPACE_EXTENSIONS, ({ request }) => {
        ({ headers } = request);
        return HttpResponse.json(
          { code: "project-access-denied", message: "Denied" },
          { status: 403 },
        );
      }),
    );
    const client = createCustomCamsWorkspaceApiClient(CLIENT_PARAMS, {
      getWorkspaceExtension,
    });

    const error = await failureOf(
      client.getWorkspaceExtension({ workspaceId: "ws-1" }),
    );

    expect(error).toBeInstanceOf(CamsClientError);
    expect(error).toMatchObject({ code: "project-access-denied", status: 403 });
    expect(headers.get("x-org-id")).toBe(ORG_ID);
    expect(headers.has("x-ac-url")).toBe(false);
    expect(headers.has("x-ac-env")).toBe(false);
  });
});
