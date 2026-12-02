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

import type {
  RunStatus,
  WorkspaceExtension,
} from "@aio-commerce-sdk/cams-client";

/** The run `run-1` as CAMS returns it, with the status and the given fields. */
export function camsRun(
  status: RunStatus["status"],
  fields: Partial<RunStatus> = {},
): RunStatus {
  return {
    id: "run-1",
    startedAt: "2026-01-01T00:00:00Z",
    status,
    step: {
      children: [],
      id: "step-1",
      meta: { label: "Upgrade" },
      name: "upgrade",
      path: [],
      status,
    },
    ...fields,
  };
}

/**
 * The extension `ext-1` as CAMS lists it for a workspace, on the SaaS instance at
 * `https://commerce.example.com` unless the scope fields say otherwise.
 */
export function camsWorkspaceExtension(
  scope: Partial<WorkspaceExtension["scope"]> = {},
): WorkspaceExtension {
  return {
    currentStatus: "INSTALLED",
    id: "ext-1",
    scope: {
      commerceBaseUrl: "https://commerce.example.com",
      commerceEnv: "saas",
      commerceId: "commerce-1",
      workspaceId: "workspace-id",
      workspaceName: "Stage",
      ...scope,
    },
  };
}
