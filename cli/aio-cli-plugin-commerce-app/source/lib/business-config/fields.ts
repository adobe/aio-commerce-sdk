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

/** A value of the business configuration: text, a boolean, or the values of a multiple list. */
export const ValueSchema = v.union([
  v.string(),
  v.boolean(),
  v.array(v.string()),
]);

/** A value of the business configuration. */
export type Value = v.InferOutput<typeof ValueSchema>;

// The deployed action resolves dynamic lists into lists. The type stays a string, so that a field
// type newer than the plugin shows as it is instead of failing the command.
/** A field of the business configuration schema, as the config action returns it. */
export const FieldSchema = v.object({
  default: v.optional(ValueSchema),
  description: v.optional(v.string()),
  label: v.optional(v.string()),
  name: v.string(),
  options: v.optional(
    v.array(v.object({ label: v.string(), value: v.string() })),
  ),
  requiredFor: v.optional(v.array(v.string())),
  selectionMode: v.optional(v.string()),
  type: v.string(),
});

/** A field of the business configuration schema. */
export type Field = v.InferOutput<typeof FieldSchema>;

/** A value at a scope, with the scope it comes from: the scope itself, a parent or the default. */
export const ConfigValueSchema = v.object({
  name: v.string(),
  origin: v.object({ code: v.string(), level: v.string() }),
  value: ValueSchema,
});

/** How a value shows to people: the values of a multiple list separated by commas. */
export function formatValue(value: Value) {
  return Array.isArray(value) ? value.join(", ") : String(value);
}
