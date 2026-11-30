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

import { createHash } from "node:crypto";

import {
  buildErrorResponse,
  forbidden,
  internalServerError,
  unauthorized,
} from "@adobe/aio-commerce-lib-core/responses";

import type { ErrorResponse } from "@adobe/aio-commerce-lib-core/responses";

/** Action input that overrides the Developer Console API base URL. */
export const DEVELOPER_CONSOLE_URL_INPUT = "AIO_COMMERCE_DEVELOPER_CONSOLE_URL";

/** Action input that selects the AIO CLI environment (`stage` or `prod`). */
export const AIO_CLI_ENV_INPUT = "AIO_CLI_ENV";

/** The Developer Console API base URL in production. */
export const PROD_DEVELOPER_CONSOLE_URL = "https://developers.adobe.io/console";

/** The Developer Console API base URL in stage. */
export const STAGE_DEVELOPER_CONSOLE_URL =
  "https://developers-stage.adobe.io/console";

/** The error code returned when the caller is not a developer of the app project. */
export const DEVELOPER_ACCESS_REQUIRED = "developer-access-required";

const HTTP_BAD_GATEWAY = 502;
const REQUEST_TIMEOUT_MS = 10_000;
const ALLOWED_TTL_MS = 5 * 60_000;
const DENIED_TTL_MS = 60_000;
const MAX_CACHED_DECISIONS = 500;
const DENIED_STATUSES = new Set([403, 404]);
const TRAILING_SLASHES_PATTERN = /\/+$/u;

/** The result of a Developer Console access check. */
type AccessDecision = { allowed: boolean; expiresAt: number };

// Decisions are kept per warm container so repeated tree expansions do not call Developer Console.
const decisions = new Map<string, AccessDecision>();

/** The caller credentials forwarded to Developer Console. */
type CallerCredentials = {
  authorization: string;
  apiKey: string;
  orgId: string;
};

/** Options for {@link requireDeveloperAccess}. */
export type DeveloperAccessOptions = {
  /** The Developer Console API base URL. */
  consoleUrl: string;

  /** The I/O Runtime namespace the action runs in. */
  namespace: string | undefined;

  /** Returns the current time in milliseconds. */
  now?: () => number;
};

/** Error raised when Developer Console answers with an unexpected status. */
class DeveloperConsoleError extends Error {
  public readonly status: number;

  public constructor(status: number) {
    super(`Developer Console responded with status ${status}`);
    this.name = "DeveloperConsoleError";
    this.status = status;
  }
}

/**
 * Reads a string action input, ignoring empty values and unresolved manifest placeholders.
 * @param inputs - The action inputs.
 * @param name - The input name.
 */
function readInput(inputs: Record<string, unknown>, name: string) {
  const value = inputs[name];
  if (typeof value !== "string") {
    return;
  }

  const trimmed = value.trim();
  return trimmed === "" || trimmed.startsWith("$") ? undefined : trimmed;
}

/**
 * Resolves the Developer Console API base URL from the action inputs.
 *
 * The URL override wins. Otherwise `AIO_CLI_ENV` selects stage, defaulting to production.
 *
 * @param inputs - The action inputs.
 */
export function resolveDeveloperConsoleUrl(
  inputs: Record<string, unknown>,
): string {
  const override = readInput(inputs, DEVELOPER_CONSOLE_URL_INPUT);
  if (override) {
    return override.replace(TRAILING_SLASHES_PATTERN, "");
  }

  return readInput(inputs, AIO_CLI_ENV_INPUT) === "stage"
    ? STAGE_DEVELOPER_CONSOLE_URL
    : PROD_DEVELOPER_CONSOLE_URL;
}

/**
 * Reads the caller credentials from the request headers.
 * @param headers - The request headers, with lowercase names.
 */
function readCallerCredentials(
  headers: Record<string, string | undefined>,
): CallerCredentials | null {
  const {
    authorization,
    "x-api-key": apiKey,
    "x-gw-ims-org-id": orgId,
  } = headers;

  if (!(authorization && apiKey && orgId)) {
    return null;
  }

  return { apiKey, authorization, orgId };
}

/**
 * Calls a Developer Console endpoint with the caller credentials.
 * @param url - The endpoint URL.
 * @param credentials - The caller credentials.
 */
async function getFromDeveloperConsole(
  url: string,
  credentials: CallerCredentials,
) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      Authorization: credentials.authorization,
      "x-api-key": credentials.apiKey,
      "x-gw-ims-org-id": credentials.orgId,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new DeveloperConsoleError(response.status);
  }

  return response;
}

/**
 * Resolves the Developer Console project that owns a Runtime namespace.
 *
 * TODO: The P1-0 spike must validate this endpoint with a user token. The aio-lib-console spec
 * documents it with a service token and a `{ projectId, workspaceId }` body.
 *
 * @param consoleUrl - The Developer Console API base URL.
 * @param namespace - The I/O Runtime namespace.
 * @param credentials - The caller credentials.
 */
async function resolveProjectId(
  consoleUrl: string,
  namespace: string,
  credentials: CallerCredentials,
) {
  const url = `${consoleUrl}/organizations/${encodeURIComponent(credentials.orgId)}/namespaces/${encodeURIComponent(namespace)}/workspace`;
  const response = await getFromDeveloperConsole(url, credentials);
  const body = (await response.json()) as { projectId?: unknown };

  if (typeof body.projectId !== "string" || body.projectId === "") {
    throw new Error("Developer Console did not return a project id");
  }

  return body.projectId;
}

/**
 * Checks that the caller can read the Developer Console project that owns the namespace.
 * @param consoleUrl - The Developer Console API base URL.
 * @param namespace - The I/O Runtime namespace.
 * @param credentials - The caller credentials.
 */
async function canReadProject(
  consoleUrl: string,
  namespace: string,
  credentials: CallerCredentials,
) {
  try {
    const projectId = await resolveProjectId(
      consoleUrl,
      namespace,
      credentials,
    );

    const url = `${consoleUrl}/organizations/${encodeURIComponent(credentials.orgId)}/projects/${encodeURIComponent(projectId)}`;
    await getFromDeveloperConsole(url, credentials);
    return true;
  } catch (error) {
    if (
      error instanceof DeveloperConsoleError &&
      DENIED_STATUSES.has(error.status)
    ) {
      return false;
    }

    throw error;
  }
}

/**
 * Builds the cache key of an access decision. The token is hashed so it is never kept in memory.
 * @param consoleUrl - The Developer Console API base URL.
 * @param namespace - The I/O Runtime namespace, which identifies a single project workspace.
 * @param credentials - The caller credentials.
 */
function cacheKey(
  consoleUrl: string,
  namespace: string,
  credentials: CallerCredentials,
) {
  return createHash("sha256")
    .update(
      [
        consoleUrl,
        namespace,
        credentials.orgId,
        credentials.authorization,
      ].join("\n"),
    )
    .digest("hex");
}

/**
 * Stores an access decision, dropping expired ones when the cache grows too large.
 * @param key - The cache key.
 * @param decision - The decision to store.
 * @param now - The current time in milliseconds.
 */
function storeDecision(key: string, decision: AccessDecision, now: number) {
  if (decisions.size >= MAX_CACHED_DECISIONS) {
    for (const [cachedKey, cached] of decisions) {
      if (cached.expiresAt <= now) {
        decisions.delete(cachedKey);
      }
    }

    if (decisions.size >= MAX_CACHED_DECISIONS) {
      decisions.clear();
    }
  }

  decisions.set(key, decision);
}

/** Builds the response returned to callers that are not developers of the app project. */
function developerAccessRequired() {
  return forbidden({
    body: {
      code: DEVELOPER_ACCESS_REQUIRED,
      message: "Only developers of the app project can read app data",
    },
  });
}

/** Clears the cached access decisions. */
export function clearDeveloperAccessCache() {
  decisions.clear();
}

/**
 * Ensures the caller is a developer of the Developer Console project that owns this app.
 *
 * The caller IMS token, API key and organization are forwarded to Developer Console. A readable
 * project grants access; a 403 or 404 denies it. Decisions are cached briefly per container.
 *
 * @param headers - The request headers, with lowercase names.
 * @param options - The Developer Console URL and the I/O Runtime namespace.
 * @returns `null` when access is granted, or the error response to return otherwise.
 */
export async function requireDeveloperAccess(
  headers: Record<string, string | undefined>,
  options: DeveloperAccessOptions,
): Promise<ErrorResponse | null> {
  const { consoleUrl, namespace, now = Date.now } = options;
  if (!namespace) {
    return internalServerError("The I/O Runtime namespace is not available");
  }

  const credentials = readCallerCredentials(headers);
  if (!credentials) {
    return unauthorized({
      body: {
        code: "missing-credentials",
        message:
          "The authorization, x-api-key and x-gw-ims-org-id headers are required",
      },
    });
  }

  const key = cacheKey(consoleUrl, namespace, credentials);
  const cached = decisions.get(key);
  if (cached && cached.expiresAt > now()) {
    return cached.allowed ? null : developerAccessRequired();
  }

  let allowed: boolean;
  try {
    allowed = await canReadProject(consoleUrl, namespace, credentials);
  } catch {
    return buildErrorResponse(HTTP_BAD_GATEWAY, {
      body: {
        code: "developer-console-unavailable",
        message:
          "Developer access could not be verified with Developer Console",
      },
    });
  }

  const ttl = allowed ? ALLOWED_TTL_MS : DENIED_TTL_MS;
  storeDecision(key, { allowed, expiresAt: now() + ttl }, now());

  return allowed ? null : developerAccessRequired();
}
