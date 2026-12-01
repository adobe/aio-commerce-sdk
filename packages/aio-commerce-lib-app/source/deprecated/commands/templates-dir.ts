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

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The build bundles this module into `deprecated/commands/index`, and tsdown copies the templates
// next to it, so the same relative paths work from the source and from the build.
const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

/** The generation templates, shared with `./project`. */
export const TEMPLATES_DIR = join(
  MODULE_DIR,
  "..",
  "..",
  "project",
  "templates",
);

/** The TypeScript build templates, which only the deprecated commands use. */
export const TYPESCRIPT_TEMPLATES_DIR = join(
  MODULE_DIR,
  "templates",
  "typescript",
);
