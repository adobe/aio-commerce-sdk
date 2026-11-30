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

/** An extension as CAMS returns it, with the fields it sends as `null`. */
export const EXTENSION = {
  configuration: {
    appConfig: {
      businessConfig: { schema: [] },
      metadata: {
        description: "An app",
        displayName: "My App",
        id: "my-app",
        version: "1.0.0",
      },
    },
    icon: null,
    project: { id: "project-1" },
    status: [
      {
        attemptId: "run-1",
        error: null,
        seq: 1,
        source: "USER",
        status: "INSTALLED",
        timestamp: "2026-01-01T00:00:00Z",
        upgradeMode: null,
        userDisplayName: "Jane Doe",
        version: "1.0.0",
      },
    ],
    workspace: { id: "ws-1" },
  },
  createdAt: "2026-01-01T00:00:00Z",
  currentStatus: "INSTALLED",
  currentVersion: "1.0.0",
  description: "An app",
  disabled: false,
  expiresAt: null,
  extId: "app-1",
  extName: "my-app",
  extensionPoints: { "commerce/backend-ui/1": {} },
  id: "ext-1",
  name: "my-app",
  rowVersion: 3,
  scope: {
    commerceBaseUrl: "https://commerce.example.com",
    commerceEnv: "paas",
    commerceId: "commerce-1",
    workspaceId: "ws-1",
    workspaceName: "Stage",
  },
  supportEmail: "support@example.com",
  title: "My App",
  updatedAt: "2026-01-02T00:00:00Z",
};

/** A run of an installation as the app returns it through CAMS. */
export const RUN = {
  activations: { start: "activation-1" },
  data: {},
  id: "run-1",
  operation: "install",
  planId: "plan-1",
  previousAttemptId: null,
  previousPlanId: null,
  startedAt: "2026-01-01T00:00:00Z",
  status: "in-progress",
  step: {
    children: [
      {
        children: [],
        id: "events",
        meta: { description: null, label: "Events" },
        name: "events",
        path: ["events"],
        status: "pending",
      },
    ],
    id: "root",
    name: "installation",
    path: [],
    status: "in-progress",
  },
};

/** A legacy run, as an app without plans returns it. */
export const LEGACY_RUN = {
  id: "run-1",
  startedAt: "2026-01-01T00:00:00Z",
  status: "in-progress",
  step: {
    children: [],
    id: "root",
    meta: { label: "Installation" },
    name: "installation",
    path: [],
    status: "in-progress",
  },
};

/** The validation of an installation. */
export const VALIDATION = {
  result: {
    children: [
      {
        children: [],
        issues: [
          {
            code: "missing-field",
            message: "A field is missing",
            severity: "warning",
          },
        ],
        meta: { label: "Events" },
        name: "events",
        path: ["events"],
      },
    ],
    issues: [],
    meta: { description: "Everything", label: "Installation" },
    name: "installation",
    path: [],
  },
  summary: { errors: 0, totalIssues: 1, warnings: 1 },
  valid: true,
};

/** A plan for review with its validation. */
export const PLAN_PREVIEW = {
  ...VALIDATION,
  plan: {
    domains: [],
    id: "plan-1",
    issues: [],
    operation: "install",
    sourceVersion: null,
    targetVersion: "1.0.0",
  },
};
