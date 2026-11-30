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

/**
 * The HTTP statuses that can succeed when the same request is sent again. They are the statuses
 * that CAMS itself treats as retryable when it calls an app (`ApiException.RETRYABLE_APP_STATUSES`).
 */
export const RETRYABLE_STATUSES = [408, 425, 429, 500, 502, 503, 504];

/**
 * Tells whether the same request can succeed later: the `retryable` flag of the answer when it has
 * one, otherwise whether its status is one of {@link RETRYABLE_STATUSES}.
 */
export function isRetryableAnswer(status: number, retryable: unknown) {
  return typeof retryable === "boolean"
    ? retryable
    : RETRYABLE_STATUSES.includes(status);
}
