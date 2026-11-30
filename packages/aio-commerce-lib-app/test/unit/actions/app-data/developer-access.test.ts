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
import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  clearDeveloperAccessCache,
  DEVELOPER_ACCESS_REQUIRED,
  PROD_DEVELOPER_CONSOLE_URL,
  requireDeveloperAccess,
  resolveDeveloperConsoleUrl,
  STAGE_DEVELOPER_CONSOLE_URL,
} from "#actions/app-data/developer-access";
import { apiServer, setupApiTestLifecycle } from "#test/setup/api";

const CONSOLE_URL = "https://console.example.com/console";
const WORKSPACE_URL = `${CONSOLE_URL}/organizations/:orgId/namespaces/:namespace/workspace`;
const PROJECT_URL = `${CONSOLE_URL}/organizations/:orgId/projects/:projectId`;

const HEADERS = {
  authorization: "Bearer user-token",
  "x-api-key": "exc_app",
  "x-gw-ims-org-id": "org@AdobeOrg",
};

const OPTIONS = { consoleUrl: CONSOLE_URL, namespace: "1234-app-stage" };

setupApiTestLifecycle();

/** Registers Developer Console handlers and returns the calls each one received. */
function mockDeveloperConsole(projectStatus: number, workspaceStatus = 200) {
  const calls = { project: [] as Request[], workspace: [] as Request[] };

  apiServer.use(
    http.get(WORKSPACE_URL, ({ request, params }) => {
      calls.workspace.push(request);
      expect(params).toEqual({
        namespace: "1234-app-stage",
        orgId: "org@AdobeOrg",
      });

      return workspaceStatus === 200
        ? HttpResponse.json({ projectId: "project-1", workspaceId: "ws-1" })
        : new HttpResponse(null, { status: workspaceStatus });
    }),
    http.get(PROJECT_URL, ({ request, params }) => {
      calls.project.push(request);
      expect(params.projectId).toBe("project-1");

      return projectStatus === 200
        ? HttpResponse.json({ id: "project-1" })
        : new HttpResponse(null, { status: projectStatus });
    }),
  );

  return calls;
}

describe("resolveDeveloperConsoleUrl", () => {
  test("defaults to production", () => {
    expect(resolveDeveloperConsoleUrl({})).toBe(PROD_DEVELOPER_CONSOLE_URL);
  });

  test("uses stage when AIO_CLI_ENV is stage", () => {
    expect(resolveDeveloperConsoleUrl({ AIO_CLI_ENV: "stage" })).toBe(
      STAGE_DEVELOPER_CONSOLE_URL,
    );
  });

  test("prefers the URL override and trims trailing slashes", () => {
    expect(
      resolveDeveloperConsoleUrl({
        AIO_CLI_ENV: "stage",
        AIO_COMMERCE_DEVELOPER_CONSOLE_URL: " https://custom.example.com/ ",
      }),
    ).toBe("https://custom.example.com");
  });

  test("ignores unresolved placeholders", () => {
    expect(
      resolveDeveloperConsoleUrl({
        AIO_CLI_ENV: "$AIO_CLI_ENV",
        AIO_COMMERCE_DEVELOPER_CONSOLE_URL:
          "$AIO_COMMERCE_DEVELOPER_CONSOLE_URL",
      }),
    ).toBe(PROD_DEVELOPER_CONSOLE_URL);
  });
});

describe("requireDeveloperAccess", () => {
  beforeEach(() => {
    clearDeveloperAccessCache();
  });

  test("grants access when the caller can read the project", async () => {
    const calls = mockDeveloperConsole(200);

    expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toBeNull();

    const [request] = calls.project;
    expect(request.headers.get("authorization")).toBe("Bearer user-token");
    expect(request.headers.get("x-api-key")).toBe("exc_app");
    expect(request.headers.get("x-gw-ims-org-id")).toBe("org@AdobeOrg");
  });

  test.each([403, 404])(
    "denies access when the project responds with %i",
    async (status) => {
      mockDeveloperConsole(status);

      expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toMatchObject({
        error: {
          body: { code: DEVELOPER_ACCESS_REQUIRED },
          statusCode: 403,
        },
      });
    },
  );

  test("denies access when the namespace lookup responds with 403", async () => {
    const calls = mockDeveloperConsole(200, 403);

    expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toMatchObject({
      error: { statusCode: 403 },
    });
    expect(calls.project).toHaveLength(0);
  });

  test.each([401, 500])(
    "returns a 502 when Developer Console responds with %i",
    async (status) => {
      mockDeveloperConsole(status);

      expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toMatchObject({
        error: {
          body: { code: "developer-console-unavailable" },
          statusCode: 502,
        },
      });
    },
  );

  test("returns a 502 when the namespace lookup has no project id", async () => {
    apiServer.use(http.get(WORKSPACE_URL, () => HttpResponse.json({})));

    expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toMatchObject({
      error: { statusCode: 502 },
    });
  });

  test("returns a 502 when Developer Console is unreachable", async () => {
    apiServer.use(http.get(WORKSPACE_URL, () => HttpResponse.error()));

    expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toMatchObject({
      error: { statusCode: 502 },
    });
  });

  test("does not cache a 502", async () => {
    mockDeveloperConsole(500);
    await requireDeveloperAccess(HEADERS, OPTIONS);

    const calls = mockDeveloperConsole(200);
    expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toBeNull();
    expect(calls.project).toHaveLength(1);
  });

  test("caches decisions until they expire", async () => {
    const calls = mockDeveloperConsole(200);
    const now = vi.fn(() => 0);

    await requireDeveloperAccess(HEADERS, { ...OPTIONS, now });
    await requireDeveloperAccess(HEADERS, { ...OPTIONS, now });
    expect(calls.project).toHaveLength(1);

    now.mockReturnValue(5 * 60_000 + 1);
    await requireDeveloperAccess(HEADERS, { ...OPTIONS, now });
    expect(calls.project).toHaveLength(2);
  });

  test("caches decisions per token", async () => {
    const calls = mockDeveloperConsole(200);

    await requireDeveloperAccess(HEADERS, OPTIONS);
    await requireDeveloperAccess(
      { ...HEADERS, authorization: "Bearer other-token" },
      OPTIONS,
    );

    expect(calls.project).toHaveLength(2);
  });

  test("returns a cached denial", async () => {
    const calls = mockDeveloperConsole(403);

    await requireDeveloperAccess(HEADERS, OPTIONS);
    expect(await requireDeveloperAccess(HEADERS, OPTIONS)).toMatchObject({
      error: { statusCode: 403 },
    });
    expect(calls.project).toHaveLength(1);
  });

  test("drops cached decisions when the cache is full", async () => {
    const calls = mockDeveloperConsole(200);

    await Array.from({ length: 501 }, (_, index) => index).reduce(
      async (previous, index) => {
        await previous;
        await requireDeveloperAccess(
          { ...HEADERS, authorization: `Bearer token-${index}` },
          OPTIONS,
        );
      },
      Promise.resolve(),
    );

    await requireDeveloperAccess(
      { ...HEADERS, authorization: "Bearer token-0" },
      OPTIONS,
    );
    expect(calls.project).toHaveLength(502);
  });

  test.each(["authorization", "x-api-key", "x-gw-ims-org-id"])(
    "returns a 401 when the %s header is missing",
    async (header) => {
      const headers: Record<string, string | undefined> = { ...HEADERS };
      delete headers[header];

      expect(await requireDeveloperAccess(headers, OPTIONS)).toMatchObject({
        error: { body: { code: "missing-credentials" }, statusCode: 401 },
      });
    },
  );

  test("returns a 500 when the namespace is not available", async () => {
    expect(
      await requireDeveloperAccess(HEADERS, {
        consoleUrl: CONSOLE_URL,
        namespace: undefined,
      }),
    ).toMatchObject({ error: { statusCode: 500 } });
  });
});
