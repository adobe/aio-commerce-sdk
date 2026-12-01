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
import {
  AppDataPathError,
  AppDataValueError,
  AppDbQueryError,
} from "@aio-commerce-sdk/common-utils/storage";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { appDataRuntimeAction } from "#actions/app-data/index";
import { createRuntimeActionParams } from "#test/fixtures/actions";

const {
  deleteAppDataMock,
  deleteAppDbDocumentMock,
  findAppDbDocumentsMock,
  getAccessTokenMock,
  listAppDataMock,
  listAppDbCollectionsMock,
  readAppDataMock,
  replaceAppDbDocumentMock,
  requireDeveloperAccessMock,
  writeAppDataMock,
} = vi.hoisted(() => ({
  deleteAppDataMock: vi.fn(),
  deleteAppDbDocumentMock: vi.fn(),
  findAppDbDocumentsMock: vi.fn(),
  getAccessTokenMock: vi.fn(),
  listAppDataMock: vi.fn(),
  listAppDbCollectionsMock: vi.fn(),
  readAppDataMock: vi.fn(),
  replaceAppDbDocumentMock: vi.fn(),
  requireDeveloperAccessMock: vi.fn(),
  writeAppDataMock: vi.fn(),
}));

vi.mock("@aio-commerce-sdk/common-utils/storage", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  deleteAppData: deleteAppDataMock,
  deleteAppDbDocument: deleteAppDbDocumentMock,
  findAppDbDocuments: findAppDbDocumentsMock,
  listAppData: listAppDataMock,
  listAppDbCollections: listAppDbCollectionsMock,
  readAppData: readAppDataMock,
  replaceAppDbDocument: replaceAppDbDocumentMock,
  writeAppData: writeAppDataMock,
}));

vi.mock("@adobe/aio-commerce-lib-auth", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getImsAuthProvider: () => ({ getAccessToken: getAccessTokenMock }),
  resolveImsAuthParams: (params: Record<string, unknown>) => params,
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
    getAccessTokenMock.mockResolvedValue("db-token");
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

  describe("GET /db/collections", () => {
    test("lists the collections with the app credentials, region and environment", async () => {
      listAppDbCollectionsMock.mockResolvedValue({
        collections: [{ count: 2, name: "orders" }],
      });

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          AIO_CLI_ENV: "stage",
          AIO_DB_REGION: "amer",
          headers: HEADERS,
          path: "/db/collections",
        }),
      );

      expect(listAppDbCollectionsMock).toHaveBeenCalledWith({
        namespace: "1234-app-stage",
        region: "amer",
        token: "db-token",
      });
      expect(process.env.AIO_DB_ENVIRONMENT).toBe("stage");
      expect(result).toMatchObject({
        body: { collections: [{ count: 2, name: "orders" }] },
        statusCode: 200,
      });
    });

    test("returns a 503 when the app has no IMS credentials", async () => {
      getAccessTokenMock.mockRejectedValue(new Error("no credentials"));

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          path: "/db/collections",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "db-unavailable" }, statusCode: 503 },
      });
    });

    test.each([
      [404, 404, "db-not-provisioned"],
      [403, 503, "db-unavailable"],
      [500, 502, "db-error"],
    ])("maps a database %i to a %i %s", async (dbStatus, status, code) => {
      listAppDbCollectionsMock.mockRejectedValue(
        Object.assign(new Error("db"), {
          httpStatusCode: dbStatus,
          name: "DbError",
          requestId: "req",
        }),
      );

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          path: "/db/collections",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code }, statusCode: status },
      });
    });
  });

  describe("GET /db/documents", () => {
    test("finds documents with the parsed query", async () => {
      const page = {
        collection: "orders",
        documents: [{ total: 1 }],
        limit: 5,
        skip: 10,
        total: 11,
      };
      findAppDbDocumentsMock.mockResolvedValue(page);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          path: "/db/documents",
          query: `collection=orders&filter=${encodeURIComponent('{"status":"paid"}')}&sort=${encodeURIComponent('{"total":-1}')}&skip=10&limit=5`,
        }),
      );

      expect(findAppDbDocumentsMock).toHaveBeenCalledWith(
        expect.objectContaining({ token: "db-token" }),
        {
          collection: "orders",
          filter: { status: "paid" },
          limit: 5,
          skip: 10,
          sort: { total: -1 },
        },
      );
      expect(result).toMatchObject({ body: page, statusCode: 200 });
    });

    test.each(["filter=not-json", "filter=%5B%5D", "limit=-1"])(
      "returns a 400 for an invalid query: %s",
      async (query) => {
        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/db/documents",
            query: `collection=orders&${query}`,
          }),
        );

        expect(result).toMatchObject({ error: { statusCode: 400 } });
        expect(findAppDbDocumentsMock).not.toHaveBeenCalled();
      },
    );

    test("returns a 400 when the filter runs code", async () => {
      findAppDbDocumentsMock.mockRejectedValue(
        new AppDbQueryError('The "$where" operator is not allowed'),
      );

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          path: "/db/documents",
          query: "collection=orders",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "invalid-query" }, statusCode: 400 },
      });
    });
  });

  describe("PUT /value", () => {
    test("writes the file", async () => {
      writeAppDataMock.mockResolvedValue(VALUE);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { format: "json", path: "scope/tree.json", value: { a: 1 } },
          headers: HEADERS,
          method: "put",
          path: "/value",
        }),
      );

      expect(writeAppDataMock).toHaveBeenCalledWith("scope/tree.json", {
        format: "json",
        value: { a: 1 },
      });
      expect(result).toMatchObject({ body: VALUE, statusCode: 200 });
    });

    test("returns a 404 when the file does not exist", async () => {
      writeAppDataMock.mockResolvedValue(null);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { format: "text", path: "missing.txt", value: "x" },
          headers: HEADERS,
          method: "put",
          path: "/value",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "not-found" }, statusCode: 404 },
      });
    });

    test("returns a 400 when a masked value cannot be restored", async () => {
      writeAppDataMock.mockRejectedValue(new AppDataValueError("masked"));

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { format: "json", path: "a.json", value: {} },
          headers: HEADERS,
          method: "put",
          path: "/value",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "invalid-value" }, statusCode: 400 },
      });
    });

    test("returns a 400 for an invalid body", async () => {
      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { format: "text", path: "a.txt", value: 1 },
          headers: HEADERS,
          method: "put",
          path: "/value",
        }),
      );

      expect(result).toMatchObject({ error: { statusCode: 400 } });
      expect(writeAppDataMock).not.toHaveBeenCalled();
    });
  });

  describe("DELETE /value", () => {
    test("deletes the path", async () => {
      deleteAppDataMock.mockResolvedValue({ deleted: 2, path: "scope/" });

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "delete",
          path: "/value",
          query: "path=scope/",
        }),
      );

      expect(deleteAppDataMock).toHaveBeenCalledWith("scope/");
      expect(result).toMatchObject({
        body: { deleted: 2, path: "scope/" },
        statusCode: 200,
      });
    });

    test("returns a 404 when nothing is deleted", async () => {
      deleteAppDataMock.mockResolvedValue(null);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "delete",
          path: "/value",
          query: "path=missing.json",
        }),
      );

      expect(result).toMatchObject({ error: { statusCode: 404 } });
    });

    test("returns a 400 when deleting the root", async () => {
      deleteAppDataMock.mockRejectedValue(new AppDataPathError("root"));

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "delete",
          path: "/value",
          query: "path=/",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "invalid-path" }, statusCode: 400 },
      });
    });
  });

  describe("PUT /db/documents", () => {
    test("replaces the document", async () => {
      const document = { _id: { $oid: "1" }, name: "b" };
      replaceAppDbDocumentMock.mockResolvedValue({
        collection: "orders",
        document,
      });

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { collection: "orders", document },
          headers: HEADERS,
          method: "put",
          path: "/db/documents",
        }),
      );

      expect(replaceAppDbDocumentMock).toHaveBeenCalledWith(
        expect.objectContaining({ token: "db-token" }),
        { collection: "orders", document },
      );
      expect(result).toMatchObject({
        body: { collection: "orders", document },
        statusCode: 200,
      });
    });

    test("returns a 404 when the document does not exist", async () => {
      replaceAppDbDocumentMock.mockResolvedValue(null);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { collection: "orders", document: { _id: 1 } },
          headers: HEADERS,
          method: "put",
          path: "/db/documents",
        }),
      );

      expect(result).toMatchObject({ error: { statusCode: 404 } });
    });
  });

  describe("DELETE /db/documents", () => {
    test("deletes the document with the parsed id", async () => {
      deleteAppDbDocumentMock.mockResolvedValue(true);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "delete",
          path: "/db/documents",
          query: `collection=orders&id=${encodeURIComponent('{"$oid":"1"}')}`,
        }),
      );

      expect(deleteAppDbDocumentMock).toHaveBeenCalledWith(
        expect.objectContaining({ token: "db-token" }),
        { collection: "orders", id: { $oid: "1" } },
      );
      expect(result).toMatchObject({
        body: { collection: "orders", deleted: 1 },
        statusCode: 200,
      });
    });

    test("returns a 404 when nothing is deleted", async () => {
      deleteAppDbDocumentMock.mockResolvedValue(false);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "delete",
          path: "/db/documents",
          query: "collection=orders&id=1",
        }),
      );

      expect(result).toMatchObject({ error: { statusCode: 404 } });
    });

    test("returns a 400 when the id is not JSON", async () => {
      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "delete",
          path: "/db/documents",
          query: "collection=orders&id=nope",
        }),
      );

      expect(result).toMatchObject({ error: { statusCode: 400 } });
      expect(deleteAppDbDocumentMock).not.toHaveBeenCalled();
    });
  });
});
