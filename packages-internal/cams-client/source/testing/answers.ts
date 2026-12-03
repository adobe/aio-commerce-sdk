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

import type * as v from "valibot";
import type { ExtensionSchema } from "#api/extensions/schema";
import type {
  PlanningIssueSchema,
  PlanPreviewSchema,
  RunStatusSchema,
  ValidationSchema,
} from "#lib/schema";

/**
 * An installed extension `ext-1` on the PaaS instance at `https://commerce.example.com`, with the
 * fields CAMS can send as `null` filled in.
 */
export const SAMPLE_EXTENSION = {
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
} satisfies v.InferInput<typeof ExtensionSchema>;

/** The run `run-1` in progress, with one pending child step, for any lifecycle operation. */
export const SAMPLE_RUN = {
  activations: { start: "activation-1" },
  data: {},
  id: "run-1",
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
    meta: { label: "Installation" },
    name: "installation",
    path: [],
    status: "in-progress",
  },
} satisfies v.InferInput<typeof RunStatusSchema>;

/** A valid validation of an installation, with one warning. */
export const SAMPLE_VALIDATION = {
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
} satisfies v.InferInput<typeof ValidationSchema>;

/** The installation plan `plan-1` for review, with {@link SAMPLE_VALIDATION}. */
export const SAMPLE_PLAN_PREVIEW = {
  ...SAMPLE_VALIDATION,
  plan: {
    domains: [],
    id: "plan-1",
    issues: [],
    operation: "install",
    sourceVersion: null,
    targetVersion: "1.0.0",
  },
} satisfies v.InferInput<typeof PlanPreviewSchema>;

/** A blocking issue of a plan, as the app returns it. */
export const SAMPLE_BLOCKING_ISSUE = {
  blocking: true,
  code: "missing-scope",
  domain: "events",
  message: "A scope is missing",
  path: ["events"],
  severity: "error",
} satisfies v.InferInput<typeof PlanningIssueSchema>;
