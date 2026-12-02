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
  byScopeId,
  getAuditLog,
  initialize,
  setConfiguration,
} from "@adobe/aio-commerce-lib-config";
import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import {
  badRequest,
  buildErrorResponse,
} from "@adobe/aio-commerce-lib-core/responses";
import * as v from "valibot";

import type {
  AuditActor,
  BusinessConfigSchema,
  GetAuditLogRequest,
  GetAuditLogResponse,
} from "@adobe/aio-commerce-lib-config";
import type { RuntimeActionParams } from "@adobe/aio-commerce-lib-core/params";

/** The value lib-config stores in the audit log in place of a secret. */
export const REDACTED_VALUE = "***REDACTED***";

/** The audit actor source recorded for changes made from the developer zone. */
export const DEVELOPER_ZONE_SOURCE = "developer-zone";

/** The most values restored by a single request. */
export const MAX_RESTORE_VALUES = 200;

const DEFAULT_HISTORY_LIMIT = 50;
const MAX_HISTORY_LIMIT = 1000;

const HTTP_NOT_FOUND = 404;
const HTTP_BAD_GATEWAY = 502;

const NonEmptyStringSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

const DateSchema = v.pipe(
  v.string(),
  v.check((value) => Number.isFinite(Date.parse(value)), "Expected a date"),
);

const IntegerSchema = v.pipe(
  v.string(),
  v.regex(/^\d+$/u, "Expected a non negative integer"),
  v.transform(Number),
);

/** The query of `GET /config/history`. */
export const ConfigHistoryQuerySchema = v.object({
  endDate: v.optional(DateSchema),
  limit: v.optional(
    v.pipe(IntegerSchema, v.minValue(1), v.maxValue(MAX_HISTORY_LIMIT)),
    String(DEFAULT_HISTORY_LIMIT),
  ),
  offset: v.optional(v.pipe(IntegerSchema, v.safeInteger()), "0"),
  scopeId: v.optional(NonEmptyStringSchema),
  startDate: v.optional(DateSchema),
  userId: v.optional(NonEmptyStringSchema),
});

/**
 * A value lib-config can persist. `null` removes the override at the scope, restoring the
 * inherited value, which is how a field that was added is reverted.
 */
const RestoreValueSchema = v.nullable(
  v.union([v.string(), v.boolean(), v.array(v.string())]),
);

/** The body of `PUT /config/history/restore`. */
export const ConfigHistoryRestoreBodySchema = v.object({
  scopeId: NonEmptyStringSchema,
  values: v.pipe(
    v.array(
      v.object({ name: NonEmptyStringSchema, value: RestoreValueSchema }),
    ),
    v.minLength(1),
    v.maxLength(MAX_RESTORE_VALUES),
  ),
});

/** The body of `PUT /config/history/restore`. */
export type ConfigHistoryRestoreBody = v.InferOutput<
  typeof ConfigHistoryRestoreBodySchema
>;

/** The params of the app-data action used by the configuration history routes. */
export type ConfigHistoryParams = RuntimeActionParams & {
  AIO_COMMERCE_CONFIG_ENCRYPTION_KEY?: string;
  configSchema?: BusinessConfigSchema;
};

/** Raised when the app-data action was deployed without the business configuration schema. */
class ConfigSchemaUnavailableError extends Error {
  public constructor() {
    super(
      "The business configuration schema is not available to this action. Regenerate the actions with the latest SDK.",
    );
    this.name = "ConfigSchemaUnavailableError";
  }
}

/**
 * Parses the configuration history query, or returns the 400 response for an invalid one.
 * @param query - The raw query params.
 */
export function parseConfigHistoryQuery(query: Record<string, string>) {
  const result = v.safeParse(ConfigHistoryQuerySchema, query);
  if (result.success) {
    return { query: result.output };
  }

  const [issue] = result.issues;
  const path = issue.path?.map((item) => item.key).join(".");
  return {
    error: badRequest({
      body: {
        code: "invalid-history-query",
        message: path ? `${path}: ${issue.message}` : issue.message,
      },
    }),
  };
}

/**
 * Reads a page of the configuration audit log.
 * @param query - The parsed configuration history query.
 */
export function readConfigHistory(
  query: v.InferOutput<typeof ConfigHistoryQuerySchema>,
): Promise<GetAuditLogResponse> {
  const { scopeId, ...filters } = query;
  const request: GetAuditLogRequest = filters;

  return getAuditLog(
    scopeId === undefined ? undefined : byScopeId(scopeId),
    request,
  );
}

/**
 * Returns the 400 response when a value is the redacted marker, which can not be restored.
 * @param values - The values to restore.
 */
export function rejectRedactedValues(
  values: ConfigHistoryRestoreBody["values"],
) {
  const redacted = values.filter(({ value }) => value === REDACTED_VALUE);
  if (redacted.length === 0) {
    return null;
  }

  return badRequest({
    body: {
      code: "redacted-value",
      message: `Secret values can not be restored: ${redacted.map(({ name }) => name).join(", ")}`,
    },
  });
}

/**
 * Builds the audit actor of a developer zone change.
 * @param userId - The IMS user id of the caller, when known.
 */
export function developerZoneActor(userId: string | undefined): AuditActor {
  return userId
    ? { source: DEVELOPER_ZONE_SOURCE, userId }
    : { source: DEVELOPER_ZONE_SOURCE };
}

/**
 * Writes the values to the scope as a new configuration change.
 * @param params - The action params, carrying the configuration schema.
 * @param body - The scope and the values to restore.
 * @param actor - The audit actor of the change.
 */
export async function restoreConfigValues(
  params: ConfigHistoryParams,
  body: ConfigHistoryRestoreBody,
  actor: AuditActor,
) {
  if (!params.configSchema) {
    throw new ConfigSchemaUnavailableError();
  }

  await initialize({ params, schema: params.configSchema });
  await setConfiguration(
    { config: body.values, metadata: { actor } },
    byScopeId(body.scopeId),
    { encryptionKey: params.AIO_COMMERCE_CONFIG_ENCRYPTION_KEY },
  );

  return {
    scopeId: body.scopeId,
    updated: body.values.map(({ name }) => name),
  };
}

const INVALID_QUERY_PREFIXES = [
  "INVALID_ARGS",
  "INVALID_AUDIT_DATES",
  "INVALID_PAGINATION",
];

/**
 * Maps a configuration history failure to an error response. Unknown failures are a 502.
 * @param error - The error thrown while reading or writing the configuration.
 */
export function toConfigHistoryErrorResponse(error: unknown) {
  if (error instanceof CommerceSdkValidationError) {
    return badRequest({
      body: {
        code: "invalid-configuration",
        issues: error.issues,
        message: error.message,
      },
    });
  }

  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith("INVALID_SCOPE")) {
    return buildErrorResponse(HTTP_NOT_FOUND, {
      body: { code: "scope-not-found", message },
    });
  }

  if (INVALID_QUERY_PREFIXES.some((prefix) => message.startsWith(prefix))) {
    return badRequest({ body: { code: "invalid-history-query", message } });
  }

  return buildErrorResponse(HTTP_BAD_GATEWAY, {
    body: { code: "config-history-error", message },
  });
}
