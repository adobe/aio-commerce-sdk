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

import { http } from "msw";

import { PROD_CAMS_URL } from "#lib/config";

import type { HttpResponseResolver } from "msw";

/** The options of {@link createCamsHandler}. */
export type CamsHandlerOptions = {
  /**
   * The URL of CAMS.
   *
   * @default "https://app-management.api.commerce.adobe.com"
   */
  baseUrl?: string;

  /** Whether the handler answers only the first request. */
  once?: boolean;
};

/**
 * Creates an msw handler for a CAMS route.
 *
 * @param method - The HTTP method, or `all`.
 * @param path - The path of the route under the base URL, such as `/v1/extensions/ext-1`.
 * @param resolver - Builds the answer.
 * @param options - See {@link CamsHandlerOptions}.
 */
export function createCamsHandler(
  method: "all" | "delete" | "get" | "patch" | "post" | "put",
  path: string,
  resolver: HttpResponseResolver,
  { baseUrl = PROD_CAMS_URL, once = false }: CamsHandlerOptions = {},
) {
  return http[method](`${baseUrl}${path}`, resolver, { once });
}
