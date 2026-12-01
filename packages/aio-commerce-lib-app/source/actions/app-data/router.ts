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

import {
  badRequest,
  notFound,
  ok,
} from "@adobe/aio-commerce-lib-core/responses";
import {
  HttpActionRouter,
  logger as withLogger,
} from "@aio-commerce-sdk/common-utils/actions";
import {
  AppDataPathError,
  AppDbQueryError,
  findAppDbDocuments,
  listAppData,
  listAppDbCollections,
  readAppData,
} from "@aio-commerce-sdk/common-utils/storage";
import * as v from "valibot";

import { SDK_LIB_VERSIONS_HEADERS } from "#actions/version";

import { resolveAppDbConnection, toAppDbErrorResponse } from "./app-db";
import {
  requireDeveloperAccess,
  resolveDeveloperConsoleUrl,
} from "./developer-access";

import type { RuntimeActionParams } from "@adobe/aio-commerce-lib-core/params";
import type { ActionResponse } from "@adobe/aio-commerce-lib-core/responses";
import type { BaseContext } from "@aio-commerce-sdk/common-utils/actions";

/** A JSON object received as a query string. */
const JsonObjectSchema = v.pipe(
  v.string(),
  v.rawTransform(({ addIssue, dataset, NEVER }) => {
    try {
      const parsed: unknown = JSON.parse(dataset.value);
      if (
        parsed !== null &&
        typeof parsed === "object" &&
        !Array.isArray(parsed)
      ) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Reported below.
    }

    addIssue({ message: "Expected a JSON object" });
    return NEVER;
  }),
);

/** A non negative integer received as a query string. */
const IntegerSchema = v.pipe(
  v.string(),
  v.regex(/^\d+$/u, "Expected a non negative integer"),
  v.transform(Number),
);

/** The context for the app-data action. */
interface AppDataActionContext extends BaseContext {
  rawParams: RuntimeActionParams;
}

/**
 * Checks developer access, then runs the read operation and maps invalid paths to a 400.
 * @param headers - The request headers.
 * @param rawParams - The action params, carrying the Developer Console inputs.
 * @param read - The read operation to run once access is granted.
 */
async function withDeveloperAccess(
  headers: Record<string, string>,
  rawParams: RuntimeActionParams,
  read: () => Promise<ActionResponse>,
) {
  const denied = await requireDeveloperAccess(headers, {
    consoleUrl: resolveDeveloperConsoleUrl(rawParams),
    namespace: process.env.__OW_NAMESPACE,
  });

  if (denied) {
    return denied;
  }

  try {
    return await read();
  } catch (error) {
    if (error instanceof AppDataPathError) {
      return badRequest({
        body: { code: "invalid-path", message: error.message },
      });
    }

    if (error instanceof AppDbQueryError) {
      return badRequest({
        body: { code: "invalid-query", message: error.message },
      });
    }

    const dbError = toAppDbErrorResponse(error);
    if (dbError) {
      return dbError;
    }

    throw error;
  }
}

/**
 * App Data action router. Read only access to the app file storage for app developers.
 *
 * Routes:
 * - GET /        List the direct children of the folder in `?path=` (the root by default).
 * - GET /value   Read the file in `?path=`, with encrypted values masked.
 * - GET /db/collections  List the App Builder Database collections with their counts.
 * - GET /db/documents    Find a page of documents in `?collection=`, with an optional
 *                        Extended JSON `?filter=` and `?sort=`, and `?skip=` and `?limit=`.
 */
export const router = new HttpActionRouter<AppDataActionContext>({
  headers: SDK_LIB_VERSIONS_HEADERS,
}).use(withLogger({ name: () => "app-data" }));

/** GET / - List a folder */
router.get("/", {
  handler: (req, { logger, rawParams }) =>
    withDeveloperAccess(req.headers, rawParams, async () => {
      logger.debug(`Listing app data under "${req.query.path ?? ""}"`);
      const listing = await listAppData(req.query.path);
      return ok({ body: listing });
    }),
  query: v.object({ path: v.optional(v.string()) }),
});

/** GET /value - Read a file */
router.get("/value", {
  handler: (req, { logger, rawParams }) =>
    withDeveloperAccess(req.headers, rawParams, async () => {
      logger.debug(`Reading app data at "${req.query.path}"`);
      const value = await readAppData(req.query.path);

      if (!value) {
        return notFound({
          body: { code: "not-found", message: "The file does not exist" },
        });
      }

      return ok({ body: value });
    }),
  query: v.object({ path: v.string() }),
});

/** GET /db/collections - List the database collections */
router.get("/db/collections", {
  handler: (req, { logger, rawParams }) =>
    withDeveloperAccess(req.headers, rawParams, async () => {
      logger.debug("Listing app database collections");
      const connection = await resolveAppDbConnection(rawParams);
      return ok({ body: await listAppDbCollections(connection) });
    }),
});

/** GET /db/documents - Find documents in a collection */
router.get("/db/documents", {
  handler: (req, { logger, rawParams }) =>
    withDeveloperAccess(req.headers, rawParams, async () => {
      logger.debug(
        `Finding app database documents in "${req.query.collection}"`,
      );
      const connection = await resolveAppDbConnection(rawParams);
      const page = await findAppDbDocuments(connection, req.query);
      return ok({ body: page });
    }),
  query: v.object({
    collection: v.pipe(v.string(), v.minLength(1)),
    filter: v.optional(JsonObjectSchema),
    limit: v.optional(IntegerSchema),
    skip: v.optional(IntegerSchema),
    sort: v.optional(JsonObjectSchema),
  }),
});
