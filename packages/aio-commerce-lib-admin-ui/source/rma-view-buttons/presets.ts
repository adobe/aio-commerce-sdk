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

import { normalizeViewButtonWorkerParams } from "../lib/view-button-request";
import { RmaViewButtonRequestSchema } from "./schema";

import type {
  ErrorResponse,
  SuccessResponse,
} from "@adobe/aio-commerce-lib-core/responses";
import type {
  RmaViewButtonErrorBody,
  RmaViewButtonRequest,
  RmaViewButtonSuccessBody,
} from "./types";

/**
 * Parses a return view-button worker request.
 * Throws `CommerceSdkValidationError` when the input is malformed.
 * @example
 * ```ts
 * const { requestId, id, rmaId } = parseRmaViewButtonRequest(params);
 * ```
 */
export function parseRmaViewButtonRequest(
  input: unknown,
): RmaViewButtonRequest {
  return parseOrThrow(
    RmaViewButtonRequestSchema,
    normalizeViewButtonWorkerParams(input),
    "Invalid return view button request",
  );
}

/** Builds an HTTP 200 response with an empty body for a return view-button worker. */
export function okRmaViewButtonResponse(): SuccessResponse<RmaViewButtonSuccessBody> {
  return ok<RmaViewButtonSuccessBody>({ body: {} });
}

/**
 * Builds an error response for a return view-button worker.
 * @param statusCode - The HTTP status code to return.
 * @param errorMessage - The message included in the response body.
 * @example
 * ```ts
 * return rmaViewButtonErrorResponse(500, "Could not approve the return");
 * ```
 */
export function rmaViewButtonErrorResponse(
  statusCode: number,
  errorMessage: string,
): ErrorResponse<RmaViewButtonErrorBody> {
  return buildErrorResponse(statusCode, { body: { message: errorMessage } });
}
