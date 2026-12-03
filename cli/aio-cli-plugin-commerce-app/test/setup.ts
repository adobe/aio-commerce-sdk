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

import aioConfig from "@adobe/aio-lib-core-config";
import { afterEach, beforeEach, vi } from "vitest";

const { env } = process;

// A DEBUG from the shell would turn on every command's diagnostics.
beforeEach(() => {
  vi.stubEnv("DEBUG", undefined);
});

// aio's config copies a project's `.env` into a new `process.env`, out of `vi.stubEnv`'s reach.
afterEach(() => {
  process.env = env;
  aioConfig.reload();
});
