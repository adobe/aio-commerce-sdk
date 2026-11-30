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

import { ExtensionSchema } from "#api/extensions/schema";
import { RunStatusSchema } from "#lib/schema";

/** The answer to an uninstallation started without a plan, with the run under `uninstallation`. */
export const UninstallationRunSchema = v.object({
  uninstallation: RunStatusSchema,
});

/** The answer to an uninstallation without a plan that needed no run. */
export const UninstallationResultSchema = v.object({
  extension: ExtensionSchema,
});
