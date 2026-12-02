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

import { init as initDb } from "@adobe/aio-lib-db";
import { EJSON } from "bson";

import { maskEncryptedValues, restoreMaskedValues } from "./app-data";

import type { DbClient, Document } from "@adobe/aio-lib-db";

/** The default number of documents returned by a query. */
export const DEFAULT_APP_DB_LIMIT = 20;

/** The maximum number of documents returned by a query. */
export const MAX_APP_DB_LIMIT = 100;

/** The maximum number of documents exported or imported in one request. */
export const MAX_APP_DB_SNAPSHOT_BATCH = 100;

/** The maximum time a query may run on the database service. */
const MAX_QUERY_TIME_MS = 10_000;

/** Query operators that run code on the database and are never accepted. */
const FORBIDDEN_OPERATORS = new Set(["$where", "$function", "$accumulator"]);

/** How to reach the App Builder Database of the app. */
export type AppDbConnectionOptions = {
  /** An IMS access token with the App Builder Data Services scopes. */
  token: string;

  /** The database region. Defaults to the first region of the environment. */
  region?: string;

  /** The runtime namespace. Defaults to `__OW_NAMESPACE`. */
  namespace?: string;

  /** A connected client, used instead of creating one. */
  client?: DbClient;
};

/** A collection of the App Builder Database. */
export type AppDbCollection = {
  name: string;
  count: number;
};

/** The collections of the App Builder Database. */
export type AppDbCollections = {
  collections: AppDbCollection[];
};

/** A read only query over a collection. */
export type FindAppDbDocumentsQuery = {
  collection: string;
  filter?: Record<string, unknown>;
  sort?: Record<string, unknown>;
  skip?: number;
  limit?: number;
};

/** A page of documents, in relaxed Extended JSON with encrypted values masked. */
export type AppDbDocuments = {
  collection: string;
  documents: unknown[];
  total: number;
  skip: number;
  limit: number;
};

/** A document that replaces the stored one with the same `_id`. */
export type ReplaceAppDbDocumentInput = {
  collection: string;
  document: Record<string, unknown>;
};

/** A document to delete, identified by its `_id` in Extended JSON. */
export type DeleteAppDbDocumentInput = {
  collection: string;
  id: unknown;
};

/** A stored document, in relaxed Extended JSON with encrypted values masked. */
export type AppDbDocument = {
  collection: string;
  document: unknown;
};

/** A page of documents to export, sorted by `_id`. */
export type ExportAppDbDocumentsQuery = {
  collection: string;
  skip?: number;
  limit?: number;
};

/**
 * A page of exported documents, in canonical Extended JSON.
 * Encrypted values are kept as stored, so the snapshot can be restored faithfully.
 */
export type AppDbExport = {
  collection: string;
  documents: Record<string, unknown>[];
  total: number;
  skip: number;
  limit: number;
};

/** A batch of documents to import, in canonical Extended JSON. */
export type ImportAppDbDocumentsInput = {
  collection: string;
  documents: Record<string, unknown>[];

  /** Whether to delete every document of the collection before importing. */
  clear?: boolean;
};

/** The outcome of importing a batch of documents. */
export type AppDbImport = {
  collection: string;
  deleted: number;
  inserted: number;
  replaced: number;
};

/** Thrown when a database query is not valid. */
export class AppDbQueryError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "AppDbQueryError";
  }
}

/**
 * Throws when a filter or sort uses an operator that runs code on the database.
 * @param value - The filter or sort to check.
 */
function assertSafeQuery(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertSafeQuery);
    return;
  }

  if (value === null || typeof value !== "object") {
    return;
  }

  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_OPERATORS.has(key)) {
      throw new AppDbQueryError(`The "${key}" operator is not allowed`);
    }

    assertSafeQuery(item);
  }
}

/**
 * Parses a filter or sort received as Extended JSON, so values like `{"$oid": "..."}` match.
 * @param value - The filter or sort.
 */
function toBson(value: Record<string, unknown> = {}): Document {
  assertSafeQuery(value);
  return EJSON.deserialize(value, { relaxed: true }) as Document;
}

/**
 * Converts a document to relaxed Extended JSON and masks its encrypted values.
 * @param document - The document returned by the database.
 */
function toJson(document: Document) {
  return maskEncryptedValues(EJSON.serialize(document, { relaxed: true }));
}

/**
 * Runs an operation with a connected database client, closing it afterwards.
 * @param options - How to reach the database.
 * @param operation - The operation to run.
 */
async function withClient<T>(
  options: AppDbConnectionOptions,
  operation: (client: DbClient) => Promise<T>,
) {
  if (options.client) {
    return operation(options.client);
  }

  const db = await initDb({
    ow: { namespace: options.namespace ?? process.env.__OW_NAMESPACE },
    region: options.region,
    token: options.token,
  });

  const client = await db.connect();
  try {
    return await operation(client);
  } finally {
    await client.close();
  }
}

/**
 * Lists the collections of the App Builder Database with their number of documents.
 * @param options - How to reach the database.
 */
export function listAppDbCollections(
  options: AppDbConnectionOptions,
): Promise<AppDbCollections> {
  return withClient(options, async (client) => {
    const listed = await client.listCollections();
    const names = listed
      .map((collection) => collection.name)
      .filter((name): name is string => typeof name === "string")
      .sort((a, b) => a.localeCompare(b));

    const collections = await Promise.all(
      names.map(async (name) => ({
        count: await client
          .collection(name)
          .countDocuments({}, { maxTimeMS: MAX_QUERY_TIME_MS }),
        name,
      })),
    );

    return { collections };
  });
}

/**
 * Finds a page of documents in a collection of the App Builder Database.
 * @param options - How to reach the database.
 * @param query - The collection, filter, sort and page to read.
 */
export async function findAppDbDocuments(
  options: AppDbConnectionOptions,
  query: FindAppDbDocumentsQuery,
): Promise<AppDbDocuments> {
  const skip = Math.max(0, Math.trunc(query.skip ?? 0));
  const limit = Math.min(
    MAX_APP_DB_LIMIT,
    Math.max(1, Math.trunc(query.limit ?? DEFAULT_APP_DB_LIMIT)),
  );

  const filter = toBson(query.filter);
  const sort = toBson(query.sort);

  return await withClient(options, async (client) => {
    const collection = client.collection(query.collection);
    const [documents, total] = await Promise.all([
      collection.findArray(filter, {
        limit,
        maxTimeMS: MAX_QUERY_TIME_MS,
        skip,
        sort,
      }),
      collection.countDocuments(filter, { maxTimeMS: MAX_QUERY_TIME_MS }),
    ]);

    return {
      collection: query.collection,
      documents: documents.map(toJson),
      limit,
      skip,
      total,
    };
  });
}

/**
 * Replaces a document of the App Builder Database, matched by its `_id`.
 *
 * The document is received as Extended JSON. Masked values are restored from the stored
 * document, so editing a document does not lose its encrypted values.
 *
 * @param options - How to reach the database.
 * @param input - The collection and the new document, which must have an `_id`.
 * @returns The new document, or `null` when no document has that `_id`.
 */
export async function replaceAppDbDocument(
  options: AppDbConnectionOptions,
  input: ReplaceAppDbDocumentInput,
): Promise<AppDbDocument | null> {
  if (!("_id" in input.document)) {
    throw new AppDbQueryError("The document must have an _id");
  }

  const filter = toBson({ _id: input.document._id });

  return await withClient(options, async (client) => {
    const collection = client.collection(input.collection);
    const stored = await collection.findOne(filter, {
      maxTimeMS: MAX_QUERY_TIME_MS,
    });

    if (!stored) {
      return null;
    }

    const restored = restoreMaskedValues(
      input.document,
      EJSON.serialize(stored, { relaxed: true }),
    ) as Record<string, unknown>;

    const replacement = toBson(restored);
    await collection.replaceOne(filter, replacement);
    return { collection: input.collection, document: toJson(replacement) };
  });
}

/**
 * Deletes a document of the App Builder Database, matched by its `_id`.
 * @param options - How to reach the database.
 * @param input - The collection and the `_id` of the document, in Extended JSON.
 * @returns Whether a document was deleted.
 */
export async function deleteAppDbDocument(
  options: AppDbConnectionOptions,
  input: DeleteAppDbDocumentInput,
): Promise<boolean> {
  const filter = toBson({ _id: input.id });

  return await withClient(options, async (client) => {
    const result = await client.collection(input.collection).deleteOne(filter);
    return Number(result.deletedCount ?? 0) > 0;
  });
}

/**
 * Clamps the page of a snapshot batch.
 * @param skip - The number of documents to skip.
 * @param limit - The number of documents to return.
 */
function toSnapshotPage(skip = 0, limit = MAX_APP_DB_SNAPSHOT_BATCH) {
  return {
    limit: Math.min(MAX_APP_DB_SNAPSHOT_BATCH, Math.max(1, Math.trunc(limit))),
    skip: Math.max(0, Math.trunc(skip)),
  };
}

/**
 * Exports a page of documents of a collection, sorted by `_id` so pages are stable.
 * @param options - How to reach the database.
 * @param query - The collection and the page to export.
 */
export async function exportAppDbDocuments(
  options: AppDbConnectionOptions,
  query: ExportAppDbDocumentsQuery,
): Promise<AppDbExport> {
  const { skip, limit } = toSnapshotPage(query.skip, query.limit);

  return await withClient(options, async (client) => {
    const collection = client.collection(query.collection);
    const [documents, total] = await Promise.all([
      collection.findArray(
        {},
        { limit, maxTimeMS: MAX_QUERY_TIME_MS, skip, sort: { _id: 1 } },
      ),
      collection.countDocuments({}, { maxTimeMS: MAX_QUERY_TIME_MS }),
    ]);

    return {
      collection: query.collection,
      documents: documents.map(
        (document) =>
          EJSON.serialize(document, { relaxed: false }) as Record<
            string,
            unknown
          >,
      ),
      limit,
      skip,
      total,
    };
  });
}

/**
 * Converts an imported document to a write: documents with an `_id` replace the stored
 * one or are inserted, the rest are inserted.
 * @param document - The document, in canonical Extended JSON.
 */
function toImportOperation(document: Record<string, unknown>) {
  const parsed = EJSON.deserialize(document, { relaxed: false }) as Document;

  if (parsed._id === undefined) {
    return { insertOne: { document: parsed } };
  }

  return {
    replaceOne: {
      filter: { _id: parsed._id },
      replacement: parsed,
      upsert: true,
    },
  };
}

/**
 * Imports a batch of documents into a collection of the App Builder Database.
 * @param options - How to reach the database.
 * @param input - The collection, the documents and whether to clear the collection first.
 */
export async function importAppDbDocuments(
  options: AppDbConnectionOptions,
  input: ImportAppDbDocumentsInput,
): Promise<AppDbImport> {
  if (input.documents.length > MAX_APP_DB_SNAPSHOT_BATCH) {
    throw new AppDbQueryError(
      `A batch cannot have more than ${MAX_APP_DB_SNAPSHOT_BATCH} documents`,
    );
  }

  const operations = input.documents.map(toImportOperation);

  return await withClient(options, async (client) => {
    const collection = client.collection(input.collection);
    let deleted = 0;

    if (input.clear) {
      const result = await collection.deleteMany({});
      deleted = Number(result.deletedCount ?? 0);
    }

    if (operations.length === 0) {
      return {
        collection: input.collection,
        deleted,
        inserted: 0,
        replaced: 0,
      };
    }

    const result = await collection.bulkWrite(operations, { ordered: true });
    return {
      collection: input.collection,
      deleted,
      inserted:
        Number(result.insertedCount ?? 0) + Number(result.upsertedCount ?? 0),
      replaced: Number(result.matchedCount ?? 0),
    };
  });
}
