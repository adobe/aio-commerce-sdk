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

/**
 * The instance plugin's answer to `commerce:instance:resolve`, the fields this plugin reads: the
 * instance, whether `--instance` named it, this folder's `.aio` selects it or it is the saved
 * default, and whether it is saved on this computer, as a selection or an alias. `null` when none
 * is selected.
 */
export const ResolvedInstanceSchema = v.nullable(
  v.object({
    baseUrl: v.string(),
    name: v.optional(v.string()),
    saved: v.boolean(),
    source: v.picklist(["selector", "local", "global"]),
    type: v.picklist(["saas", "paas"]),
  }),
);

/** An instance the resolve hook answers with. */
export type ResolvedInstance = NonNullable<
  v.InferOutput<typeof ResolvedInstanceSchema>
>;

/** How the context rows name where an instance came from, when `--instance` didn't name it. */
export const SOURCES = {
  global: "saved default",
  local: "selected by this project",
} as const;
