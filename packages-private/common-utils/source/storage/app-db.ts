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

import { maskEncryptedValues } from "./app-data";

import type { DbClient, Document } from "@adobe/aio-lib-db";

/** The default number of documents returned by a query. */
export const DEFAULT_APP_DB_LIMIT = 20;

/** The maximum number of documents returned by a query. */
export const MAX_APP_DB_LIMIT = 100;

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
