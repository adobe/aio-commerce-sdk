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

import { forbidden } from "@adobe/aio-commerce-lib-core/responses";
import { AppDataPathError } from "@aio-commerce-sdk/common-utils/storage";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { appDataRuntimeAction } from "#actions/app-data/index";
import { createRuntimeActionParams } from "#test/fixtures/actions";

const { listAppDataMock, readAppDataMock, requireDeveloperAccessMock } =
  vi.hoisted(() => ({
    listAppDataMock: vi.fn(),
    readAppDataMock: vi.fn(),
    requireDeveloperAccessMock: vi.fn(),
  }));

vi.mock("@aio-commerce-sdk/common-utils/storage", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listAppData: listAppDataMock,
  readAppData: readAppDataMock,
}));

vi.mock("#actions/app-data/developer-access", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireDeveloperAccess: requireDeveloperAccessMock,
}));

const HEADERS = {
  authorization: "Bearer user-token",
  "x-api-key": "exc_app",
  "x-gw-ims-org-id": "org@AdobeOrg",
};

const LISTING = {
  entries: [{ name: "scope", path: "scope/", type: "folder" }],
  path: "",
  truncated: false,
};

const VALUE = {
  format: "json",
  lastModified: "2026-01-01T00:00:00.000Z",
  path: "scope/tree.json",
  size: 2,
  truncated: false,
  value: {},
};

describe("appDataRuntimeAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("__OW_NAMESPACE", "1234-app-stage");
    requireDeveloperAccessMock.mockResolvedValue(null);
  });

  test("checks developer access with the request headers and namespace", async () => {
    listAppDataMock.mockResolvedValue(LISTING);

    await appDataRuntimeAction(
      createRuntimeActionParams({
        AIO_CLI_ENV: "stage",
        headers: HEADERS,
      }),
    );

    expect(requireDeveloperAccessMock).toHaveBeenCalledWith(
      expect.objectContaining(HEADERS),
      {
        consoleUrl: "https://developers-stage.adobe.io/console",
        namespace: "1234-app-stage",
      },
    );
  });

  test("returns the access check response when access is denied", async () => {
    requireDeveloperAccessMock.mockResolvedValue(
      forbidden({ body: { code: "developer-access-required", message: "no" } }),
    );

    const result = await appDataRuntimeAction(
      createRuntimeActionParams({ headers: HEADERS }),
    );

    expect(result).toMatchObject({ error: { statusCode: 403 } });
    expect(listAppDataMock).not.toHaveBeenCalled();
  });

  describe("GET /", () => {
    test("lists the root by default", async () => {
      listAppDataMock.mockResolvedValue(LISTING);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({ headers: HEADERS }),
      );

      expect(listAppDataMock).toHaveBeenCalledWith(undefined);
      expect(result).toMatchObject({ body: LISTING, statusCode: 200 });
    });

    test("lists the folder in the path query param", async () => {
      listAppDataMock.mockResolvedValue({ ...LISTING, path: "scope/" });

      await appDataRuntimeAction(
        createRuntimeActionParams({ headers: HEADERS, query: "path=scope/" }),
      );

      expect(listAppDataMock).toHaveBeenCalledWith("scope/");
    });

    test("returns a 400 for an invalid path", async () => {
      listAppDataMock.mockRejectedValue(new AppDataPathError("Invalid path"));

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({ headers: HEADERS, query: "path=../" }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "invalid-path" }, statusCode: 400 },
      });
    });

    test("returns a 500 for an unexpected storage error", async () => {
      listAppDataMock.mockRejectedValue(new Error("storage down"));

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({ headers: HEADERS }),
      );

      expect(result).toMatchObject({ error: { statusCode: 500 } });
    });
  });

  describe("GET /value", () => {
    test("returns the file content", async () => {
      readAppDataMock.mockResolvedValue(VALUE);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          path: "/value",
          query: "path=scope/tree.json",
        }),
      );

      expect(readAppDataMock).toHaveBeenCalledWith("scope/tree.json");
      expect(result).toMatchObject({ body: VALUE, statusCode: 200 });
    });

    test("returns a 404 when the file does not exist", async () => {
      readAppDataMock.mockResolvedValue(null);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          path: "/value",
          query: "path=missing.json",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "not-found" }, statusCode: 404 },
      });
    });

    test("returns a 400 when the path query param is missing", async () => {
      const result = await appDataRuntimeAction(
        createRuntimeActionParams({ headers: HEADERS, path: "/value" }),
      );

      expect(result).toMatchObject({ error: { statusCode: 400 } });
      expect(readAppDataMock).not.toHaveBeenCalled();
    });
  });
});
