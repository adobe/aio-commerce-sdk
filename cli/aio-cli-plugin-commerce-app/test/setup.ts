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

// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { afterEach, beforeEach, vi } from "vitest";

const { env } = process;

// DEBUG turns on the diagnostics of every command, so no test inherits it from the shell.
beforeEach(() => {
  vi.stubEnv("DEBUG", undefined);
});

// Commands reload aio's config in the project, which copies the project's `.env` into a new
// `process.env` object that `vi.stubEnv` doesn't reach. Put the original object back, where
// `unstubEnvs` undoes the stubs before the next test, and reload aio's config outside any project
// so it forgets the variables it copied.
afterEach(() => {
  process.env = env;
  aioConfig.reload();
});
