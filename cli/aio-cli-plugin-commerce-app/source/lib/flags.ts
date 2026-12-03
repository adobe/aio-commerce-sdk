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

import { Flags } from "@oclif/core";

/** The shared `--dry-run` flag: run every read and check, change nothing. */
export const dryRunFlag = Flags.boolean({
  description:
    "Run every read and check, and show what would change, without changing it.",
});

/** The help of `--extension`. */
const EXTENSION_DESCRIPTION =
  "The extension point to update, such as commerce/extensibility/1, besides the files every extension point shares. Defaults to every extension point.";

/** The `--extension` flag of commands run by hand; hooks use {@link hookExtensionFlag}. */
export const extensionFlag = Flags.string({
  description: EXTENSION_DESCRIPTION,
  helpValue: "<id>",
});

/** `--extension` of a hook, which App Builder sets through `EXTENSION`. */
export const hookExtensionFlag = Flags.string({
  description: EXTENSION_DESCRIPTION,
  env: "EXTENSION",
  helpValue: "<id>",
});
