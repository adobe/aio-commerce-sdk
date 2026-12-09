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

import { isPlainObject } from "es-toolkit";

import type { JsonObject, JsonValue } from "type-fest";

/** How many items a page holds when the path doesn't set `searchCriteria[pageSize]`. */
const PAGE_SIZE = 100;

/** A page of a REST list: its items and how many items the list holds in all. */
type ListPage = JsonObject & { items: JsonValue[]; total_count: number };

/**
 * Sets the page a path asks for, and the page size when the path has none.
 *
 * @param path - The path relative to the REST API, with its query.
 * @param page - The page, from 1.
 *
 * @returns The path, relative to the REST API, with `searchCriteria[currentPage]`.
 */
export function pagePath(path: string, page: number) {
  const url = new URL(path, "https://commerce.invalid/");

  url.searchParams.set("searchCriteria[currentPage]", String(page));

  if (!url.searchParams.has("searchCriteria[pageSize]")) {
    url.searchParams.set("searchCriteria[pageSize]", String(PAGE_SIZE));
  }

  return `${url.pathname.slice(1)}${url.search}`;
}

/**
 * Checks whether a body is a page of a REST list, with `items` and `total_count`.
 * @param body - The parsed body.
 */
export function isListPage(body: unknown): body is ListPage {
  return (
    isPlainObject(body) &&
    Array.isArray(body.items) &&
    typeof body.total_count === "number"
  );
}
