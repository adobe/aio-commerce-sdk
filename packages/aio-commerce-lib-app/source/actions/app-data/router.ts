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
  listAppData,
  readAppData,
} from "@aio-commerce-sdk/common-utils/storage";
import * as v from "valibot";

import { SDK_LIB_VERSIONS_HEADERS } from "#actions/version";

import {
  requireDeveloperAccess,
  resolveDeveloperConsoleUrl,
} from "./developer-access";

import type { RuntimeActionParams } from "@adobe/aio-commerce-lib-core/params";
import type { ActionResponse } from "@adobe/aio-commerce-lib-core/responses";
import type { BaseContext } from "@aio-commerce-sdk/common-utils/actions";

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

    throw error;
  }
}

/**
 * App Data action router. Read only access to the app file storage for app developers.
 *
 * Routes:
 * - GET /        List the direct children of the folder in `?path=` (the root by default).
 * - GET /value   Read the file in `?path=`, with encrypted values masked.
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
