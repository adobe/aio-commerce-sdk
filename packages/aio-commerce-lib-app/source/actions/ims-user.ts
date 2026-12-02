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

const BEARER_PREFIX = /^bearer\s+/iu;

/**
 * Reads the IMS user id from the bearer token of a request, for audit attribution only.
 *
 * The token is not verified here: the gateway (`require-adobe-auth`) already validated it.
 * Returns `undefined` when the header is missing or the token carries no `user_id` claim.
 *
 * @param headers - The request headers, with lowercase names.
 */
export function readImsUserId(
  headers: Record<string, string | undefined> | undefined,
): string | undefined {
  const authorization = headers?.authorization;
  if (!authorization) {
    return;
  }

  const [, payload] = authorization.replace(BEARER_PREFIX, "").split(".");
  if (!payload) {
    return;
  }

  const claims = parseClaims(payload);
  const userId =
    claims !== null && typeof claims === "object"
      ? (claims as { user_id?: unknown }).user_id
      : undefined;

  return typeof userId === "string" && userId.trim() !== ""
    ? userId
    : undefined;
}

/** Decodes the base64url JSON payload of a JWT, or returns `null` when it is malformed. */
function parseClaims(payload: string): unknown {
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
