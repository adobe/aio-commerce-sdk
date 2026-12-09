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

import { CommandError } from "@adobe/aio-cli-lib-commerce";

/** The most pages `--paginate` gets, so a list Commerce misreports can't run forever. */
export const MAX_PAGES = 1000;

/**
 * The error of a list with more pages than `--paginate` gets, before it gets any page after the
 * first.
 *
 * @param pages - How many pages the list has.
 */
export function tooManyPages(pages: number) {
  return new CommandError({
    code: "too-many-pages",
    details: { maxPages: MAX_PAGES, pages },
    hint: "Narrow the list with a filter, or ask for bigger pages.",
    message: `The list has ${pages} pages, more than the ${MAX_PAGES} that --paginate gets.`,
  });
}

/**
 * The error of a page after the first that failed: the page's own error, with the page and how
 * many items the earlier pages held. Nothing printed, so the list is never shown incomplete.
 *
 * @param error - The error of the page.
 * @param progress - The page that failed and how many items the pages before it held.
 */
export function pageFailed(
  error: CommandError,
  { page, rowsFetched }: { page: number; rowsFetched: number },
) {
  return new CommandError(
    {
      code: error.code,
      details: { ...error.details, page, rowsFetched },
      exit: error.exit,
      hint: error.hint,
      message: error.message,
      next: error.next,
      possibleCauses: error.possibleCauses,
      retryable: error.retryable,
      retryAfterMs: error.retryAfterMs,
      rows: [
        ...error.rows,
        ["Fetched", `${rowsFetched} items before page ${page}, not printed`],
      ],
    },
    { cause: error.cause },
  );
}
