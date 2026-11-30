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
 * Client of the Commerce App Management Service (CAMS). It runs in Node.js and in browsers.
 * @packageDocumentation
 */

export {
  createCamsInstanceClient,
  createCamsWorkspaceClient,
} from "./api-client";
export {
  CAMS_REQUEST_TIMEOUT_MS,
  PROD_CAMS_URL,
  STAGE_CAMS_URL,
} from "./config";
export { CamsClientError, CamsConflictError } from "./errors";
export { CamsHttpClient } from "./http-client";

export type { CamsInstanceClient, CamsWorkspaceClient } from "./api-client";
export type { CamsRequest } from "./errors";
export type {
  CamsAuth,
  CamsHttpClientConfig,
  CamsHttpClientParams,
  CommerceInstance,
} from "./http-client";
export type {
  AttemptStatus,
  Extension,
  ExtensionParams,
  FindAttemptParams,
  FindExtensionParams,
  StartUpgradeParams,
  UpgradePlan,
} from "./schema";
