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

import { isJsonObject } from "#lib/json";

import type { JsonValue } from "type-fest";

/** The variable `--paginate` sets page by page, which the document must declare. */
export const CURRENT_PAGE = /\$currentPage\b/u;

/** A paged list in a GraphQL answer: where it sits under `data`, its items and its page count. */
type PagedList = {
  path: readonly string[];
  items: JsonValue[];
  totalPages: number;
};

/**
 * Finds the first object with `items` and `page_info.total_pages` in an answer's `data`, as
 * Commerce's lists such as `products` and `categories` answer.
 *
 * @param value - The answer's `data`, or a value under it.
 * @param path - The keys that lead from `data` to the value.
 */
export function findPagedList(
  value: JsonValue | undefined,
  path: readonly string[] = [],
): PagedList | undefined {
  if (!isJsonObject(value)) {
    return;
  }

  const { items, page_info: pageInfo } = value;

  if (
    Array.isArray(items) &&
    isJsonObject(pageInfo) &&
    typeof pageInfo.total_pages === "number"
  ) {
    return { items: [...items], path, totalPages: pageInfo.total_pages };
  }

  for (const [key, child] of Object.entries(value)) {
    const list = findPagedList(child, [...path, key]);

    if (list !== undefined) {
      return list;
    }
  }
}

/**
 * Replaces the items of the list at `path` in an answer's `data`.
 *
 * @param value - The answer's `data`, or a value under it.
 * @param path - The keys that lead from the value to the list.
 * @param items - The items to put in the list.
 */
export function withItems(
  value: JsonValue,
  path: readonly string[],
  items: JsonValue[],
): JsonValue {
  if (!isJsonObject(value)) {
    return value;
  }

  const [key, ...rest] = path;

  if (key === undefined) {
    return { ...value, items };
  }

  return { ...value, [key]: withItems(value[key] ?? null, rest, items) };
}
