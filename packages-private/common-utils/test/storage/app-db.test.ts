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

import { ObjectId } from "bson";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { MASKED_VALUE } from "#storage/app-data";
import {
  AppDbQueryError,
  deleteAppDbDocument,
  exportAppDbDocuments,
  findAppDbDocuments,
  importAppDbDocuments,
  listAppDbCollections,
  MAX_APP_DB_LIMIT,
  MAX_APP_DB_SNAPSHOT_BATCH,
  replaceAppDbDocument,
} from "#storage/app-db";

import type { DbClient } from "@adobe/aio-lib-db";

const mocks = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock("@adobe/aio-lib-db", () => ({ init: mocks.init }));

const ID = "665f1c2e8b3e4a0012345678";

/** Builds a database client whose collections return the given documents. */
function mockClient(collections: Record<string, unknown[]>) {
  const findArray = vi.fn((_filter: unknown, _options: unknown) =>
    Promise.resolve(Object.values(collections)[0] ?? []),
  );
  const countDocuments = vi.fn((_filter: unknown, _options: unknown) =>
    Promise.resolve(7),
  );

  const findOne = vi.fn((_filter: unknown, _options?: unknown) =>
    Promise.resolve((Object.values(collections)[0]?.[0] ?? null) as unknown),
  );
  const replaceOne = vi.fn((_filter: unknown, _replacement: unknown) =>
    Promise.resolve({ matchedCount: 1, modifiedCount: 1 }),
  );
  const deleteOne = vi.fn((_filter: unknown) =>
    Promise.resolve({ deletedCount: 1 }),
  );
  const deleteMany = vi.fn((_filter: unknown) =>
    Promise.resolve({ deletedCount: 3 }),
  );
  const bulkWrite = vi.fn((_operations: unknown, _options?: unknown) =>
    Promise.resolve({ insertedCount: 1, matchedCount: 1, upsertedCount: 1 }),
  );

  const client = {
    close: vi.fn(() => Promise.resolve()),
    collection: vi.fn(() => ({
      bulkWrite,
      countDocuments,
      deleteMany,
      deleteOne,
      findArray,
      findOne,
      replaceOne,
    })),
    listCollections: vi.fn(() =>
      Promise.resolve(Object.keys(collections).map((name) => ({ name }))),
    ),
  };

  return {
    bulkWrite,
    client: client as unknown as DbClient,
    close: client.close,
    collection: client.collection,
    countDocuments,
    deleteMany,
    deleteOne,
    findArray,
    findOne,
    replaceOne,
  };
}

describe("app-db", () => {
  beforeEach(() => {
    mocks.init.mockReset();
  });

  describe("listAppDbCollections", () => {
    test("returns the collections sorted by name with their counts", async () => {
      const { client } = mockClient({ orders: [], customers: [] });

      await expect(
        listAppDbCollections({ client, token: "token" }),
      ).resolves.toEqual({
        collections: [
          { count: 7, name: "customers" },
          { count: 7, name: "orders" },
        ],
      });
    });

    test("connects with the token, region and namespace and closes the client", async () => {
      const { client, close } = mockClient({ orders: [] });
      const connect = vi.fn(() => Promise.resolve(client));
      mocks.init.mockResolvedValue({ connect });

      await listAppDbCollections({
        namespace: "ns",
        region: "amer",
        token: "token",
      });

      expect(mocks.init).toHaveBeenCalledWith({
        ow: { namespace: "ns" },
        region: "amer",
        token: "token",
      });
      expect(close).toHaveBeenCalledOnce();
    });

    test("closes the client when the operation fails", async () => {
      const { client, close } = mockClient({});
      vi.mocked(client.listCollections).mockRejectedValue(new Error("boom"));
      mocks.init.mockResolvedValue({ connect: () => Promise.resolve(client) });

      await expect(listAppDbCollections({ token: "token" })).rejects.toThrow(
        "boom",
      );
      expect(close).toHaveBeenCalledOnce();
    });
  });

  describe("findAppDbDocuments", () => {
    test("returns documents as relaxed Extended JSON with encrypted values masked", async () => {
      const { client } = mockClient({
        orders: [
          {
            _id: new ObjectId(ID),
            createdAt: new Date("2026-01-02T03:04:05.000Z"),
            secret: "enc:abc",
            total: 10,
          },
        ],
      });

      await expect(
        findAppDbDocuments(
          { client, token: "token" },
          { collection: "orders" },
        ),
      ).resolves.toEqual({
        collection: "orders",
        documents: [
          {
            _id: { $oid: ID },
            createdAt: { $date: "2026-01-02T03:04:05Z" },
            secret: MASKED_VALUE,
            total: 10,
          },
        ],
        limit: 20,
        skip: 0,
        total: 7,
      });
    });

    test("parses Extended JSON filters and clamps the page", async () => {
      const { client, countDocuments, findArray } = mockClient({ orders: [] });

      await findAppDbDocuments(
        { client, token: "token" },
        {
          collection: "orders",
          filter: { _id: { $oid: ID } },
          limit: 1000,
          skip: -5,
          sort: { total: -1 },
        },
      );

      const [filter, options] = findArray.mock.calls[0];
      expect((filter as { _id: unknown })._id).toBeInstanceOf(ObjectId);
      expect(options).toMatchObject({
        limit: MAX_APP_DB_LIMIT,
        skip: 0,
        sort: { total: -1 },
      });
      expect(countDocuments.mock.calls[0][0]).toEqual(filter);
    });

    test.each([
      { $where: "this.a == 1" },
      { $expr: { $function: { body: "" } } },
      { $or: [{ a: 1 }, { $where: "1" }] },
    ])("rejects filters that run code: %o", async (filter) => {
      const { client, findArray } = mockClient({ orders: [] });

      await expect(
        findAppDbDocuments(
          { client, token: "token" },
          { collection: "orders", filter },
        ),
      ).rejects.toBeInstanceOf(AppDbQueryError);
      expect(findArray).not.toHaveBeenCalled();
    });
  });

  describe("replaceAppDbDocument", () => {
    test("replaces the document and keeps the encrypted values", async () => {
      const { client, findOne, replaceOne } = mockClient({
        customers: [{ _id: new ObjectId(ID), name: "a", token: "enc:abc" }],
      });

      const result = await replaceAppDbDocument(
        { client, token: "token" },
        {
          collection: "customers",
          document: { _id: { $oid: ID }, name: "b", token: MASKED_VALUE },
        },
      );

      expect(findOne.mock.calls[0][0]).toEqual({ _id: new ObjectId(ID) });
      expect(replaceOne).toHaveBeenCalledWith(
        { _id: new ObjectId(ID) },
        { _id: new ObjectId(ID), name: "b", token: "enc:abc" },
      );
      expect(result).toEqual({
        collection: "customers",
        document: { _id: { $oid: ID }, name: "b", token: MASKED_VALUE },
      });
    });

    test("returns null when the document does not exist", async () => {
      const { client, replaceOne } = mockClient({ customers: [] });

      await expect(
        replaceAppDbDocument(
          { client, token: "token" },
          { collection: "customers", document: { _id: 1 } },
        ),
      ).resolves.toBeNull();
      expect(replaceOne).not.toHaveBeenCalled();
    });

    test("requires an _id", async () => {
      const { client } = mockClient({ customers: [] });

      await expect(
        replaceAppDbDocument(
          { client, token: "token" },
          { collection: "customers", document: { name: "a" } },
        ),
      ).rejects.toBeInstanceOf(AppDbQueryError);
    });
  });

  describe("deleteAppDbDocument", () => {
    test("deletes the document matching the _id", async () => {
      const { client, deleteOne } = mockClient({ customers: [] });

      await expect(
        deleteAppDbDocument(
          { client, token: "token" },
          { collection: "customers", id: { $oid: ID } },
        ),
      ).resolves.toBe(true);
      expect(deleteOne).toHaveBeenCalledWith({ _id: new ObjectId(ID) });
    });

    test("returns false when nothing was deleted", async () => {
      const { client, deleteOne } = mockClient({ customers: [] });
      deleteOne.mockResolvedValue({ deletedCount: 0 });

      await expect(
        deleteAppDbDocument(
          { client, token: "token" },
          { collection: "customers", id: 1 },
        ),
      ).resolves.toBe(false);
    });
  });

  describe("exportAppDbDocuments", () => {
    test("returns a page sorted by _id in canonical Extended JSON, unmasked", async () => {
      const { client, findArray } = mockClient({
        customers: [{ _id: new ObjectId(ID), age: 3, secret: "enc:abc" }],
      });

      await expect(
        exportAppDbDocuments(
          { client, token: "token" },
          { collection: "customers", limit: 500, skip: 10 },
        ),
      ).resolves.toEqual({
        collection: "customers",
        documents: [
          {
            _id: { $oid: ID },
            age: { $numberInt: "3" },
            secret: "enc:abc",
          },
        ],
        limit: MAX_APP_DB_SNAPSHOT_BATCH,
        skip: 10,
        total: 7,
      });
      expect(findArray).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          limit: MAX_APP_DB_SNAPSHOT_BATCH,
          skip: 10,
          sort: { _id: 1 },
        }),
      );
    });
  });

  describe("importAppDbDocuments", () => {
    test("upserts documents with an _id and inserts the rest", async () => {
      const { bulkWrite, client, deleteMany } = mockClient({ customers: [] });

      await expect(
        importAppDbDocuments(
          { client, token: "token" },
          {
            collection: "customers",
            documents: [
              { _id: { $oid: ID }, age: { $numberInt: "3" } },
              { a: "x" },
            ],
          },
        ),
      ).resolves.toEqual({
        collection: "customers",
        deleted: 0,
        inserted: 2,
        replaced: 1,
      });
      expect(deleteMany).not.toHaveBeenCalled();

      const [operations] = bulkWrite.mock.calls[0] as [
        Record<string, { replacement?: Record<string, unknown> }>[],
      ];
      expect(operations[0]?.replaceOne).toMatchObject({
        filter: { _id: new ObjectId(ID) },
        upsert: true,
      });
      expect(operations[0]?.replaceOne?.replacement?.age).toEqual(
        expect.objectContaining({ value: 3 }),
      );
      expect(operations[1]).toEqual({ insertOne: { document: { a: "x" } } });
    });

    test("clears the collection first when asked", async () => {
      const { bulkWrite, client, deleteMany } = mockClient({ customers: [] });

      await expect(
        importAppDbDocuments(
          { client, token: "token" },
          { clear: true, collection: "customers", documents: [] },
        ),
      ).resolves.toEqual({
        collection: "customers",
        deleted: 3,
        inserted: 0,
        replaced: 0,
      });
      expect(deleteMany).toHaveBeenCalledWith({});
      expect(bulkWrite).not.toHaveBeenCalled();
    });

    test("rejects batches that are too large", async () => {
      const { client } = mockClient({ customers: [] });

      await expect(
        importAppDbDocuments(
          { client, token: "token" },
          {
            collection: "customers",
            documents: Array.from(
              { length: MAX_APP_DB_SNAPSHOT_BATCH + 1 },
              () => ({}),
            ),
          },
        ),
      ).rejects.toBeInstanceOf(AppDbQueryError);
    });
  });
});
