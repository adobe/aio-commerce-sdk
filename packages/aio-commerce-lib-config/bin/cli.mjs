#!/usr/bin/env node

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

const REPLACEMENTS = {
  setup: "aio commerce app config encryption setup",
  validate: "aio commerce app config encryption doctor",
};

const [command, target] = process.argv.slice(2);

const replacement =
  command === "encryption" && Object.hasOwn(REPLACEMENTS, target)
    ? REPLACEMENTS[target]
    : "the aio commerce app config commands";

console.warn(
  `Warning: the aio-commerce-lib-config CLI is deprecated and will be removed in the next major version. Use ${replacement} instead, from the aio plugin @adobe/aio-cli-plugin-commerce.`,
);

try {
  await import("../dist/es/commands/index.mjs");
} catch (e) {
  if (e.code && e.code === "ERR_MODULE_NOT_FOUND") {
    console.error("CLI was not built!");
    process.exit(1);
  }

  throw e;
}
