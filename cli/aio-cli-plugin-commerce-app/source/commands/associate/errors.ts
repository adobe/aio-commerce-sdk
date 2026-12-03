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

import { CommandError } from "@aio-cli-plugin-commerce/common/errors";

/**
 * Creates the error of an association that CAMS refused.
 *
 * @param code - CAMS's code for the refusal.
 * @param message - CAMS's message, when it sent one.
 */
export function createAssociationRefusedError(
  code: string,
  message: string | undefined,
) {
  if (code === "workspace-already-associated") {
    return new CommandError({
      code,
      hint: "Run `aio commerce app unassociate` first, then associate the app again.",
      message:
        message ||
        "The workspace is already associated with another Commerce instance.",
    });
  }

  return new CommandError({
    code,
    hint: "Run `aio commerce app doctor` to check the app.",
    message: message || `The app can't be associated: ${code}.`,
  });
}
