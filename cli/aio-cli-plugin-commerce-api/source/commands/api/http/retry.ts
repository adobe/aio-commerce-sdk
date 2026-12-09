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

import * as v from "valibot";

/** The methods that change nothing, which a transient failure retries, as ky names them. */
export const SAFE_METHODS = ["get", "head"];

/** The statuses of a transient failure, which ky retries for {@link SAFE_METHODS}. */
export const RETRY_STATUSES = new Set([408, 413, 429, 500, 502, 503, 504]);

/**
 * The error ky throws for a status it retried, with the last response. ky has already read its
 * body into `data`: the JSON, the text, or `undefined` for an empty body.
 */
export const RetriedResponseSchema = v.object({
  data: v.unknown(),
  name: v.literal("HTTPError"),
  response: v.instance(Response),
});

/** What {@link trackRetries} returns. */
export type RetryTracker = ReturnType<typeof trackRetries>;

/**
 * Counts how often the request in flight was tried again, through a `beforeRetry` hook, and
 * announces the first retry of the command.
 *
 * @param announce - Called on the first retry.
 * @returns The hook, the count, which the caller sets to 0 before each request, and `announce`,
 * which the caller can replace, such as while a spinner shows.
 */
export function trackRetries(announce: () => void) {
  let announced = false;
  const tracker = {
    announce,
    beforeRetry: ({ retryCount }: { retryCount: number }) => {
      tracker.count = retryCount;

      if (!announced) {
        announced = true;
        tracker.announce();
      }
    },
    count: 0,
  };

  return tracker;
}
