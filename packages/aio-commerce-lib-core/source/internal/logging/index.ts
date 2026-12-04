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

/**
 * This module exports shared logging utilities for the AIO Commerce SDK.
 * Internal to the AIO Commerce SDK: not covered by semver and not meant for application code.
 * @internal
 * @packageDocumentation
 */

import util from "node:util";

/**
 * Shorthand to inspect an object.
 *
 * @param obj - The object to inspect.
 * @returns A string representation of the object.
 */
export function inspect(
  obj: unknown,
  params: util.InspectOptions = {},
): string {
  return util.inspect(obj, {
    depth: null,
    ...params,
  });
}
