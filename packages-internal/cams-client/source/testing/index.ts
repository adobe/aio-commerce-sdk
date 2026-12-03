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
 * msw handlers and sample answers for the tests of code that calls CAMS. The answers follow the
 * schemas of the client, so a change of the contract breaks the samples at type check.
 *
 * @packageDocumentation
 */

/** biome-ignore-all lint/performance/noBarrelFile: This is the testing entrypoint. */

export {
  SAMPLE_BLOCKING_ISSUE,
  SAMPLE_EXTENSION,
  SAMPLE_PLAN_PREVIEW,
  SAMPLE_RUN,
  SAMPLE_VALIDATION,
} from "./answers";
export { createCamsAppError, createCamsProblem } from "./errors";
export { createCamsHandler } from "./handlers";

export type { CamsHandlerOptions } from "./handlers";
