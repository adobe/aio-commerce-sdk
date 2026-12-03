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

import { HTTP_CONFLICT } from "@adobe/aio-commerce-lib-core/responses";
import { HttpResponse } from "msw";

import type { ErrorAnswer } from "#lib/answer";

/**
 * Creates the answer of a refusal or error of CAMS itself, as Spring renders it:
 * `application/problem+json` with the `code` and the other fields at the top level.
 *
 * @param code - The code of the problem.
 * @param fields - The other fields, such as `detail` or the details a refusal carries.
 * @param status - The HTTP status.
 */
export function createCamsProblem(
  code: string,
  fields: ErrorAnswer["body"] = {},
  status = HTTP_CONFLICT,
) {
  return new HttpResponse(
    JSON.stringify({
      code,
      detail: `Refused: ${code}`,
      status,
      title: "Error",
      type: "about:blank",
      ...fields,
    }),
    { headers: { "Content-Type": "application/problem+json" }, status },
  );
}

/**
 * Creates the answer of a refusal or error of the app, which CAMS passes through as
 * `application/json`.
 *
 * @param code - The code of the error.
 * @param fields - The other fields, such as `message` or the details a refusal carries.
 * @param status - The HTTP status.
 */
export function createCamsAppError(
  code: string,
  fields: ErrorAnswer["body"],
  status = HTTP_CONFLICT,
) {
  return HttpResponse.json({ code, ...fields }, { status });
}
