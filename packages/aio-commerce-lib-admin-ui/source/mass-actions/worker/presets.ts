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

import { parseOrThrow } from "@adobe/aio-commerce-lib-core/internal/validation";
import { buildErrorResponse, ok } from "@adobe/aio-commerce-lib-core/responses";

import { MassActionRequestSchema } from "./schema";

import type {
  ErrorResponse,
  SuccessResponse,
} from "@adobe/aio-commerce-lib-core/responses";
import type {
  MassActionErrorBody,
  MassActionRequest,
  MassActionResponseBody,
} from "./types";

/**
 * Parses and validates the JSON body Commerce POSTs to a worker mass action handler.
 *
 * Throws a `CommerceSdkValidationError` if the input is malformed.
 *
 * @example
 * ```ts
 * import { parseMassActionRequest } from "@adobe/aio-commerce-lib-admin-ui/mass-actions";
 *
 * export async function main(params: unknown) {
 *   const { requestId, gridType, selectedIds } = parseMassActionRequest(params);
 *   // process selectedIds...
 * }
 * ```
 */
export function parseMassActionRequest(input: unknown): MassActionRequest {
  return parseOrThrow(
    MassActionRequestSchema,
    input,
    "Invalid mass action request",
  );
}

/**
 * Builds an HTTP 200 success response for a worker mass action.
 *
 * Commerce determines success from the HTTP status code. You may optionally
 * include any fields in `body` for your own logging or auditing purposes.
 *
 * @example
 * ```ts
 * return okMassActionResponse();
 * return okMassActionResponse({ exported: selectedIds.length });
 * ```
 */
export function okMassActionResponse(
  body: MassActionResponseBody = {},
): SuccessResponse<MassActionResponseBody> {
  return ok<MassActionResponseBody>({ body });
}

/**
 * Builds an error response for a worker mass action with the given HTTP status code.
 *
 * @param statusCode - The HTTP status code to return.
 * @param errorMessage - Error message included in the response body as `{ message }`.
 *
 * @example
 * ```ts
 * return massActionErrorResponse(422, "Request entity is unprocessable");
 * ```
 */
export function massActionErrorResponse(
  statusCode: number,
  errorMessage: string,
): ErrorResponse<MassActionErrorBody> {
  return buildErrorResponse(statusCode, { body: { message: errorMessage } });
}
