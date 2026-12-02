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

/** biome-ignore-all lint/performance/noBarrelFile: This is the package entrypoint. */

export * from "./api/association/endpoints";
export * from "./api/extensions/endpoints";
export { EXTENSION_STATUSES } from "./api/extensions/schema";
export * from "./api/installation/endpoints";
export * from "./api/uninstallation/endpoints";
export * from "./api/upgrades/endpoints";
export * from "./api/workspaces/endpoints";
export {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
  createCustomCamsInstanceApiClient,
  createCustomCamsWorkspaceApiClient,
} from "./lib/api-client";
export {
  CAMS_REQUEST_TIMEOUT_MS,
  PROD_CAMS_URL,
  STAGE_CAMS_URL,
} from "./lib/config";
export { CamsClientError, CamsConflictError } from "./lib/errors";
export { CamsHttpClient } from "./lib/http-client";
export { DEFAULT_MAX_CONSECUTIVE_FAILURES, isRunFinished } from "./lib/runs";
export { LIFECYCLE_OPERATIONS, RUN_STATUSES } from "./lib/schema";

export type { AssociationParams } from "./api/association/schema";
export type {
  Association,
  AssociationOutcome,
  AssociationPreview,
} from "./api/association/types";
export type { UpdateExtensionParams } from "./api/extensions/schema";
export type {
  AppConfig,
  Extension,
  ExtensionDeletionOutcome,
  ExtensionStatus,
  ExtensionUpdateOutcome,
  ScopeSync,
  Unassociation,
} from "./api/extensions/types";
export type {
  InstallationPreviewOutcome,
  InstallationStartOutcome,
} from "./api/installation/types";
export type {
  UninstallationPreviewOutcome,
  UninstallationStartOutcome,
} from "./api/uninstallation/types";
export type {
  UpgradePreviewOutcome,
  UpgradeStartOutcome,
} from "./api/upgrades/types";
export type { WorkspaceParams } from "./api/workspaces/schema";
export type { WorkspaceExtension } from "./api/workspaces/types";
export type { CamsErrorOrigin } from "./lib/answer";
export type {
  CamsApiFunction,
  CamsInstanceApiClient,
  CamsInstanceApiClientParams,
  CamsWorkspaceApiClient,
  CamsWorkspaceApiClientParams,
} from "./lib/api-client";
export type { CamsRequest } from "./lib/errors";
export type {
  CamsAuth,
  CamsHttpClientConfig,
  CamsHttpClientParams,
  CommerceInstance,
} from "./lib/http-client";
export type { Refusal } from "./lib/outcomes";
export type { FollowRunOptions } from "./lib/runs";
export type {
  ExtensionParams,
  Plan,
  PlannedStartParams,
  PlanningIssue,
  PlanPreview,
  RunParams,
  RunStatus,
  StartParams,
  Validation,
} from "./lib/schema";
