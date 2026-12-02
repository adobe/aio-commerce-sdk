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
import { forbidden } from "@adobe/aio-commerce-lib-core/responses";
import {
  AppDataPathError,
  AppDataValueError,
  AppDbQueryError,
} from "@aio-commerce-sdk/common-utils/storage";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { resetAppStates } from "#actions/app-data/app-state";
import {
  appDataRuntimeAction,
  createAppDataRuntimeAction,
} from "#actions/app-data/index";
import { createRuntimeActionParams } from "#test/fixtures/actions";

import type { BusinessConfigSchema } from "@adobe/aio-commerce-lib-config";

const {
  deleteAppDataMock,
  deleteAppDbDocumentMock,
  exportAppDbDocumentsMock,
  findAppDbDocumentsMock,
  getAccessTokenMock,
  getAuditLogMock,
  importAppDbDocumentsMock,
  initializeConfigMock,
  initStateMock,
  listAppDataMock,
  listAppDbCollectionsMock,
  readAppDataMock,
  replaceAppDbDocumentMock,
  requireDeveloperAccessMock,
  setConfigurationMock,
  writeAppDataMock,
} = vi.hoisted(() => ({
  deleteAppDataMock: vi.fn(),
  deleteAppDbDocumentMock: vi.fn(),
  exportAppDbDocumentsMock: vi.fn(),
  findAppDbDocumentsMock: vi.fn(),
  getAccessTokenMock: vi.fn(),
  getAuditLogMock: vi.fn(),
  importAppDbDocumentsMock: vi.fn(),
  initializeConfigMock: vi.fn(),
  initStateMock: vi.fn(),
  listAppDataMock: vi.fn(),
  listAppDbCollectionsMock: vi.fn(),
  readAppDataMock: vi.fn(),
  replaceAppDbDocumentMock: vi.fn(),
  requireDeveloperAccessMock: vi.fn(),
  setConfigurationMock: vi.fn(),
  writeAppDataMock: vi.fn(),
}));

vi.mock("@aio-commerce-sdk/common-utils/storage", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  deleteAppData: deleteAppDataMock,
  deleteAppDbDocument: deleteAppDbDocumentMock,
  exportAppDbDocuments: exportAppDbDocumentsMock,
  findAppDbDocuments: findAppDbDocumentsMock,
  importAppDbDocuments: importAppDbDocumentsMock,
  listAppData: listAppDataMock,
  listAppDbCollections: listAppDbCollectionsMock,
  readAppData: readAppDataMock,
  replaceAppDbDocument: replaceAppDbDocumentMock,
  writeAppData: writeAppDataMock,
}));

vi.mock("@adobe/aio-lib-state", () => ({ init: initStateMock }));

vi.mock("@adobe/aio-commerce-lib-auth", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getImsAuthProvider: () => ({ getAccessToken: getAccessTokenMock }),
  resolveImsAuthParams: (params: Record<string, unknown>) => params,
}));

vi.mock("@adobe/aio-commerce-lib-config", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getAuditLog: getAuditLogMock,
  initialize: initializeConfigMock,
  setConfiguration: setConfigurationMock,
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
    resetAppStates();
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

  describe("GET /db/export", () => {
    test("exports a page of the collection", async () => {
      const page = {
        collection: "orders",
        documents: [{ _id: { $oid: "1" } }],
        limit: 100,
        skip: 0,
        total: 1,
      };
      exportAppDbDocumentsMock.mockResolvedValue(page);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "get",
          path: "/db/export",
          query: "collection=orders&skip=0&limit=100",
        }),
      );

      expect(exportAppDbDocumentsMock).toHaveBeenCalledWith(
        expect.objectContaining({ token: "db-token" }),
        { collection: "orders", limit: 100, skip: 0 },
      );
      expect(result).toMatchObject({ body: page, statusCode: 200 });
    });

    test("returns a 400 without a collection", async () => {
      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          headers: HEADERS,
          method: "get",
          path: "/db/export",
        }),
      );

      expect(result).toMatchObject({ error: { statusCode: 400 } });
      expect(exportAppDbDocumentsMock).not.toHaveBeenCalled();
    });
  });

  describe("POST /db/import", () => {
    test("imports the batch", async () => {
      const body = {
        clear: true,
        collection: "orders",
        documents: [{ _id: { $oid: "1" } }],
      };
      const summary = {
        collection: "orders",
        deleted: 2,
        inserted: 1,
        replaced: 0,
      };
      importAppDbDocumentsMock.mockResolvedValue(summary);

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body,
          headers: HEADERS,
          method: "post",
          path: "/db/import",
        }),
      );

      expect(importAppDbDocumentsMock).toHaveBeenCalledWith(
        expect.objectContaining({ token: "db-token" }),
        body,
      );
      expect(result).toMatchObject({ body: summary, statusCode: 200 });
    });

    test("returns a 400 for an invalid batch", async () => {
      importAppDbDocumentsMock.mockRejectedValue(
        new AppDbQueryError("Too many documents"),
      );

      const result = await appDataRuntimeAction(
        createRuntimeActionParams({
          body: { collection: "orders", documents: [] },
          headers: HEADERS,
          method: "post",
          path: "/db/import",
        }),
      );

      expect(result).toMatchObject({
        error: { body: { code: "invalid-query" }, statusCode: 400 },
      });
    });
  });

  describe("state routes", () => {
    const EXPIRATION = "2026-12-03T00:00:00.000Z";
    const stateMock = {
      delete: vi.fn(),
      get: vi.fn(),
      list: vi.fn(),
      put: vi.fn(),
      stats: vi.fn(),
    };

    /** Creates an `aio-lib-state` error, as thrown by the library. */
    function stateError(code: string, message = code) {
      return Object.assign(new Error(message), {
        code,
        name: "AdobeStateLibError",
      });
    }

    /** Creates a `state.list` generator yielding the given pages. */
    function listPages(...pages: string[][]) {
      return async function* () {
        for (const keys of pages) {
          yield { keys };
        }
      };
    }

    beforeEach(() => {
      initStateMock.mockResolvedValue(stateMock);
      stateMock.stats.mockResolvedValue({
        bytesKeys: 10,
        bytesValues: 20,
        keys: 2,
      });
    });

    describe("GET /state/keys", () => {
      test("lists every key, sorted, in the default region", async () => {
        stateMock.list.mockImplementation(listPages(["b", "c"], ["a"]));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(initStateMock).toHaveBeenCalledWith({ region: "amer" });
        expect(stateMock.list).toHaveBeenCalledWith({ match: "*" });
        expect(result).toMatchObject({
          body: {
            keys: ["a", "b", "c"],
            region: "amer",
            stats: { bytesKeys: 10, bytesValues: 20, keys: 2 },
            truncated: false,
          },
          statusCode: 200,
        });
      });

      test("uses the region of the action by default", async () => {
        vi.stubEnv("__OW_REGION", "eu-west-1");
        stateMock.list.mockImplementation(listPages([]));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(initStateMock).toHaveBeenCalledWith({ region: "emea" });
        expect(result).toMatchObject({ body: { region: "emea" } });
      });

      test("falls back to amer when the default region is not available", async () => {
        vi.stubEnv("__OW_REGION", "eu-west-1");
        initStateMock.mockImplementation(({ region }) =>
          region === "amer"
            ? Promise.resolve(stateMock)
            : Promise.reject(stateError("ERROR_BAD_ARGUMENT")),
        );
        stateMock.list.mockImplementation(listPages(["a"]));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(initStateMock).toHaveBeenCalledWith({ region: "emea" });
        expect(initStateMock).toHaveBeenCalledWith({ region: "amer" });
        expect(result).toMatchObject({
          body: { keys: ["a"], region: "amer" },
          statusCode: 200,
        });
      });

      test("lists the keys matching the pattern in the region", async () => {
        stateMock.list.mockImplementation(listPages(["config.a"]));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/state/keys",
            query: "match=config.*&region=apac",
          }),
        );

        expect(initStateMock).toHaveBeenCalledWith({ region: "apac" });
        expect(stateMock.list).toHaveBeenCalledWith({ match: "config.*" });
        expect(result).toMatchObject({
          body: { keys: ["config.a"], region: "apac" },
        });
      });

      test("stops at 5000 keys and flags the listing as truncated", async () => {
        const keys = Array.from({ length: 3000 }, (_, i) => `k${i}`);
        stateMock.list.mockImplementation(
          listPages(
            keys,
            keys.map((key) => `${key}x`),
          ),
        );

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(result).toMatchObject({ body: { truncated: true } });
        expect(
          (result as unknown as { body: { keys: string[] } }).body.keys,
        ).toHaveLength(5000);
      });

      test("returns null stats when they cannot be read", async () => {
        stateMock.list.mockImplementation(listPages(["a"]));
        stateMock.stats.mockRejectedValue(new Error("stats down"));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(result).toMatchObject({
          body: { keys: ["a"], stats: null },
          statusCode: 200,
        });
      });

      test.each(["match=a/b", "region=mars"])(
        "returns a 400 for an invalid query (%s)",
        async (query) => {
          const result = await appDataRuntimeAction(
            createRuntimeActionParams({
              headers: HEADERS,
              path: "/state/keys",
              query,
            }),
          );

          expect(result).toMatchObject({ error: { statusCode: 400 } });
          expect(initStateMock).not.toHaveBeenCalled();
        },
      );

      test("returns a 400 when the region is not available", async () => {
        initStateMock.mockRejectedValue(
          stateError("ERROR_BAD_ARGUMENT", "stage only supports amer"),
        );

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/state/keys",
            query: "region=emea",
          }),
        );

        expect(result).toMatchObject({
          error: {
            body: {
              code: "invalid-state-argument",
              message: "stage only supports amer",
            },
            statusCode: 400,
          },
        });
      });

      test("retries the init after a failure", async () => {
        initStateMock.mockRejectedValueOnce(stateError("ERROR_INTERNAL"));
        stateMock.list.mockImplementation(listPages([]));

        const params = createRuntimeActionParams({
          headers: HEADERS,
          path: "/state/keys",
        });
        const failed = await appDataRuntimeAction(params);
        const retried = await appDataRuntimeAction(params);

        expect(failed).toMatchObject({
          error: { body: { code: "state-error" }, statusCode: 502 },
        });
        expect(retried).toMatchObject({ statusCode: 200 });
      });

      test.each([
        ["ERROR_UNAUTHORIZED", 503, "state-unavailable"],
        ["ERROR_BAD_CREDENTIALS", 503, "state-unavailable"],
        ["ERROR_REQUEST_RATE_TOO_HIGH", 429, "state-rate-limited"],
        ["ERROR_INTERNAL", 502, "state-error"],
      ] as const)(
        "maps %s to a %i response",
        async (code, statusCode, bodyCode) => {
          stateMock.list.mockImplementation(() => {
            throw stateError(code);
          });

          const result = await appDataRuntimeAction(
            createRuntimeActionParams({
              headers: HEADERS,
              path: "/state/keys",
            }),
          );

          expect(result).toMatchObject({
            error: { body: { code: bodyCode }, statusCode },
          });
        },
      );

      test("returns a 500 for an unexpected error", async () => {
        stateMock.list.mockImplementation(() => {
          throw new Error("boom");
        });

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(result).toMatchObject({ error: { statusCode: 500 } });
      });

      test("checks developer access first", async () => {
        requireDeveloperAccessMock.mockResolvedValue(
          forbidden({
            body: { code: "developer-access-required", message: "no" },
          }),
        );

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({ headers: HEADERS, path: "/state/keys" }),
        );

        expect(result).toMatchObject({ error: { statusCode: 403 } });
        expect(initStateMock).not.toHaveBeenCalled();
      });
    });

    describe("GET /state/value", () => {
      test("returns the value with its expiration", async () => {
        stateMock.get.mockResolvedValue({ expiration: EXPIRATION, value: "v" });

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/state/value",
            query: "key=config.a&region=amer",
          }),
        );

        expect(stateMock.get).toHaveBeenCalledWith("config.a");
        expect(result).toMatchObject({
          body: { expiration: EXPIRATION, key: "config.a", value: "v" },
          statusCode: 200,
        });
      });

      test("returns a 404 when the key does not exist", async () => {
        stateMock.get.mockResolvedValue(undefined);

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/state/value",
            query: "key=missing",
          }),
        );

        expect(result).toMatchObject({
          error: { body: { code: "not-found" }, statusCode: 404 },
        });
      });

      test.each([undefined, "key=a*", "key="])(
        "returns a 400 for a missing or invalid key (%s)",
        async (query) => {
          const result = await appDataRuntimeAction(
            createRuntimeActionParams({
              headers: HEADERS,
              path: "/state/value",
              query,
            }),
          );

          expect(result).toMatchObject({ error: { statusCode: 400 } });
          expect(stateMock.get).not.toHaveBeenCalled();
        },
      );
    });

    describe("PUT /state/value", () => {
      test("writes the value and returns its expiration", async () => {
        stateMock.put.mockResolvedValue("config.a");
        stateMock.get.mockResolvedValue({ expiration: EXPIRATION, value: "v" });

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            body: { key: "config.a", region: "amer", ttl: 60, value: "v" },
            headers: HEADERS,
            method: "put",
            path: "/state/value",
          }),
        );

        expect(stateMock.put).toHaveBeenCalledWith("config.a", "v", {
          ttl: 60,
        });
        expect(result).toMatchObject({
          body: { expiration: EXPIRATION, key: "config.a" },
          statusCode: 200,
        });
      });

      test("keeps the default TTL when none is given", async () => {
        stateMock.put.mockResolvedValue("a");
        stateMock.get.mockResolvedValue(undefined);

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            body: { key: "a", value: "" },
            headers: HEADERS,
            method: "put",
            path: "/state/value",
          }),
        );

        expect(stateMock.put).toHaveBeenCalledWith("a", "", undefined);
        expect(result).toMatchObject({
          body: { expiration: null, key: "a" },
          statusCode: 200,
        });
      });

      test.each([
        { key: "a", value: 1 },
        { value: "v" },
        { key: "a" },
        { key: "a/b", value: "v" },
        { key: "a", ttl: 0, value: "v" },
        { key: "a", ttl: 1.5, value: "v" },
        { key: "a", ttl: 31_536_001, value: "v" },
        { key: "a", region: "mars", value: "v" },
      ])("returns a 400 for an invalid body (%o)", async (body) => {
        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            body,
            headers: HEADERS,
            method: "put",
            path: "/state/value",
          }),
        );

        expect(result).toMatchObject({ error: { statusCode: 400 } });
        expect(stateMock.put).not.toHaveBeenCalled();
      });

      test("returns a 413 when the value is too large", async () => {
        stateMock.put.mockRejectedValue(stateError("ERROR_PAYLOAD_TOO_LARGE"));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            body: { key: "a", value: "v" },
            headers: HEADERS,
            method: "put",
            path: "/state/value",
          }),
        );

        expect(result).toMatchObject({
          error: {
            body: { code: "state-payload-too-large" },
            statusCode: 413,
          },
        });
      });
    });

    describe("DELETE /state/value", () => {
      test("deletes the key", async () => {
        stateMock.delete.mockResolvedValue("a");

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            method: "delete",
            path: "/state/value",
            query: "key=a&region=amer",
          }),
        );

        expect(stateMock.delete).toHaveBeenCalledWith("a");
        expect(result).toMatchObject({
          body: { deleted: true, key: "a" },
          statusCode: 200,
        });
      });

      test("reports a missing key as not deleted", async () => {
        stateMock.delete.mockResolvedValue(null);

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            method: "delete",
            path: "/state/value",
            query: "key=missing",
          }),
        );

        expect(result).toMatchObject({
          body: { deleted: false, key: "missing" },
          statusCode: 200,
        });
      });

      test("returns a 400 for a missing key", async () => {
        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            method: "delete",
            path: "/state/value",
          }),
        );

        expect(result).toMatchObject({ error: { statusCode: 400 } });
        expect(stateMock.delete).not.toHaveBeenCalled();
      });

      test("maps a state error to a response", async () => {
        stateMock.delete.mockRejectedValue(stateError("ERROR_UNAUTHORIZED"));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            method: "delete",
            path: "/state/value",
            query: "key=a",
          }),
        );

        expect(result).toMatchObject({
          error: { body: { code: "state-unavailable" }, statusCode: 503 },
        });
      });
    });
  });

  describe("configuration history", () => {
    const CONFIG_SCHEMA: BusinessConfigSchema = [
      { name: "mode", type: "text" },
    ];
    const AUDIT_LOG = {
      entries: [
        {
          actor: { source: "commerce-app-management", userId: "u@AdobeID" },
          changes: [
            {
              name: "mode",
              new: { origin: { code: "global", level: "global" }, value: "b" },
              old: { origin: { code: "global", level: "global" }, value: "a" },
              type: "modified",
            },
          ],
          id: "entry-1",
          scope: { code: "global", id: "scope-1", level: "global" },
          timestamp: "2026-01-01T00:00:00.000Z",
        },
      ],
      pagination: { hasMore: false, limit: 50, offset: 0, total: 1 },
    };

    function bearerFor(payload: object) {
      const encoded = Buffer.from(JSON.stringify(payload)).toString(
        "base64url",
      );
      return `Bearer header.${encoded}.signature`;
    }

    function restore(body: unknown, params: Record<string, unknown> = {}) {
      return appDataRuntimeAction(
        createRuntimeActionParams({
          body,
          configSchema: CONFIG_SCHEMA,
          headers: HEADERS,
          method: "put",
          path: "/config/history/restore",
          ...params,
        }),
      );
    }

    describe("GET /config/history", () => {
      test("returns the audit log with the default pagination", async () => {
        getAuditLogMock.mockResolvedValue(AUDIT_LOG);

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/config/history",
          }),
        );

        expect(result).toMatchObject({ body: AUDIT_LOG, statusCode: 200 });
        expect(getAuditLogMock).toHaveBeenCalledWith(undefined, {
          limit: 50,
          offset: 0,
        });
      });

      test("passes the scope selector and the filters", async () => {
        getAuditLogMock.mockResolvedValue(AUDIT_LOG);

        await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/config/history",
            query:
              "scopeId=scope-1&userId=u%40AdobeID&startDate=2026-01-01T00:00:00.000Z&endDate=2026-02-01&limit=10&offset=20",
          }),
        );

        expect(getAuditLogMock).toHaveBeenCalledWith(
          { by: { _tag: "scopeId", scopeId: "scope-1" } },
          {
            endDate: "2026-02-01",
            limit: 10,
            offset: 20,
            startDate: "2026-01-01T00:00:00.000Z",
            userId: "u@AdobeID",
          },
        );
      });

      test.each([
        "limit=0",
        "limit=1001",
        "limit=abc",
        "offset=-1",
        "startDate=yesterday",
        "endDate=not-a-date",
        "scopeId=",
      ])("returns a 400 for the invalid query %s", async (query) => {
        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/config/history",
            query,
          }),
        );

        expect(result).toMatchObject({
          error: { body: { code: "invalid-history-query" }, statusCode: 400 },
        });
        expect(getAuditLogMock).not.toHaveBeenCalled();
      });

      test.each([
        ["INVALID_SCOPE_ID: No scope found for id x", 404, "scope-not-found"],
        ["INVALID_AUDIT_DATES: bad", 400, "invalid-history-query"],
        ["storage is down", 502, "config-history-error"],
      ])("maps the error %s", async (message, statusCode, code) => {
        getAuditLogMock.mockRejectedValue(new Error(message));

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/config/history",
            query: "scopeId=x",
          }),
        );

        expect(result).toMatchObject({
          error: { body: { code, message }, statusCode },
        });
      });

      test("returns the access check response when access is denied", async () => {
        requireDeveloperAccessMock.mockResolvedValue(
          forbidden({
            body: { code: "developer-access-required", message: "no" },
          }),
        );

        const result = await appDataRuntimeAction(
          createRuntimeActionParams({
            headers: HEADERS,
            path: "/config/history",
          }),
        );

        expect(result).toMatchObject({ error: { statusCode: 403 } });
        expect(getAuditLogMock).not.toHaveBeenCalled();
      });
    });

    describe("PUT /config/history/restore", () => {
      test("writes the values as a developer zone change", async () => {
        setConfigurationMock.mockResolvedValue({});

        const result = await restore(
          {
            scopeId: "scope-1",
            values: [
              { name: "mode", value: "a" },
              { name: "added", value: null },
            ],
          },
          { AIO_COMMERCE_CONFIG_ENCRYPTION_KEY: "key" },
        );

        expect(result).toMatchObject({
          body: { scopeId: "scope-1", updated: ["mode", "added"] },
          statusCode: 200,
        });
        expect(initializeConfigMock).toHaveBeenCalledWith(
          expect.objectContaining({ schema: CONFIG_SCHEMA }),
        );
        expect(setConfigurationMock).toHaveBeenCalledWith(
          {
            config: [
              { name: "mode", value: "a" },
              { name: "added", value: null },
            ],
            metadata: { actor: { source: "developer-zone" } },
          },
          { by: { _tag: "scopeId", scopeId: "scope-1" } },
          { encryptionKey: "key" },
        );
      });

      test("records the IMS user of the bearer token", async () => {
        setConfigurationMock.mockResolvedValue({});

        await restore(
          { scopeId: "scope-1", values: [{ name: "mode", value: "a" }] },
          {
            headers: {
              ...HEADERS,
              authorization: bearerFor({ user_id: "u@AdobeID" }),
            },
          },
        );

        expect(setConfigurationMock).toHaveBeenCalledWith(
          expect.objectContaining({
            metadata: {
              actor: { source: "developer-zone", userId: "u@AdobeID" },
            },
          }),
          expect.any(Object),
          expect.any(Object),
        );
      });

      test("rejects a redacted secret", async () => {
        const result = await restore({
          scopeId: "scope-1",
          values: [
            { name: "mode", value: "a" },
            { name: "apiKey", value: "***REDACTED***" },
          ],
        });

        expect(result).toMatchObject({
          error: { body: { code: "redacted-value" }, statusCode: 400 },
        });
        expect(setConfigurationMock).not.toHaveBeenCalled();
      });

      test.each([
        ["a missing scope", { values: [{ name: "mode", value: "a" }] }],
        ["no values", { scopeId: "scope-1", values: [] }],
        [
          "too many values",
          {
            scopeId: "scope-1",
            values: Array.from({ length: 201 }, (_, index) => ({
              name: `f${index}`,
              value: "a",
            })),
          },
        ],
        [
          "an unsupported value",
          { scopeId: "scope-1", values: [{ name: "mode", value: 1 }] },
        ],
      ])("returns a 400 for %s", async (_, body) => {
        const result = await restore(body);

        expect(result).toMatchObject({ error: { statusCode: 400 } });
        expect(setConfigurationMock).not.toHaveBeenCalled();
      });

      test("returns a 502 without the configuration schema", async () => {
        const result = await restore(
          { scopeId: "scope-1", values: [{ name: "mode", value: "a" }] },
          { configSchema: undefined },
        );

        expect(result).toMatchObject({
          error: { body: { code: "config-history-error" }, statusCode: 502 },
        });
        expect(setConfigurationMock).not.toHaveBeenCalled();
      });

      test("maps a validation error to a 400", async () => {
        setConfigurationMock.mockRejectedValue(
          new CommerceSdkValidationError("Invalid configuration", {
            issues: [],
          }),
        );

        const result = await restore({
          scopeId: "scope-1",
          values: [{ name: "mode", value: "a" }],
        });

        expect(result).toMatchObject({
          error: { body: { code: "invalid-configuration" }, statusCode: 400 },
        });
      });

      test("maps an unknown scope to a 404", async () => {
        setConfigurationMock.mockRejectedValue(
          new Error("INVALID_SCOPE_ID: No scope found for id x"),
        );

        const result = await restore({
          scopeId: "x",
          values: [{ name: "mode", value: "a" }],
        });

        expect(result).toMatchObject({
          error: { body: { code: "scope-not-found" }, statusCode: 404 },
        });
      });

      test("maps other errors to a 502", async () => {
        setConfigurationMock.mockRejectedValue(new Error("boom"));

        const result = await restore({
          scopeId: "scope-1",
          values: [{ name: "mode", value: "a" }],
        });

        expect(result).toMatchObject({
          error: { body: { code: "config-history-error" }, statusCode: 502 },
        });
      });

      test("uses the schema given to the action factory", async () => {
        setConfigurationMock.mockResolvedValue({});
        const handler = createAppDataRuntimeAction({
          configSchema: CONFIG_SCHEMA,
        });

        const result = await handler(
          createRuntimeActionParams({
            body: {
              scopeId: "scope-1",
              values: [{ name: "mode", value: "a" }],
            },
            headers: HEADERS,
            method: "put",
            path: "/config/history/restore",
          }),
        );

        expect(result).toMatchObject({ statusCode: 200 });
        expect(initializeConfigMock).toHaveBeenCalledWith(
          expect.objectContaining({ schema: CONFIG_SCHEMA }),
        );
      });

      test("returns the access check response when access is denied", async () => {
        requireDeveloperAccessMock.mockResolvedValue(
          forbidden({
            body: { code: "developer-access-required", message: "no" },
          }),
        );

        const result = await restore({
          scopeId: "scope-1",
          values: [{ name: "mode", value: "a" }],
        });

        expect(result).toMatchObject({ error: { statusCode: 403 } });
        expect(setConfigurationMock).not.toHaveBeenCalled();
      });
    });
  });
});
