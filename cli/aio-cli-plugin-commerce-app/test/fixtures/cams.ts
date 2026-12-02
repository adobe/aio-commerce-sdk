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

import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// @ts-expect-error - The library doesn't export types.
import aioConfig from "@adobe/aio-lib-core-config";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";

import { linkPackage } from "#test/fixtures/lib-app";
import { APP_PROJECT, writeProjectFiles } from "#test/fixtures/project";

import type { ExtensionStatus } from "@aio-commerce-sdk/cams-client";
import type { HttpResponseResolver } from "msw";

export const CAMS_URL = "https://app-management.api.commerce.adobe.com";
export const INSTANCE_URL = "https://commerce.example.com";
export const ORG_ID = "org-1@AdobeOrg";
export const TOKEN = "user-token";

const EXTENSION_PATH = "/v1/extensions/ext-1";

export const camsServer = setupServer();

/** The `method path` of every request CAMS got, in order. */
export const camsRequests: string[] = [];

/** The app project of the running test. Each test runs in its `src` folder. */
export let projectDir = "";

/**
 * Runs every test of the file against an msw server for CAMS, from the `src` folder of a new app
 * project with the packed lib-app linked, with aio's config set through environment variables: a workspace, a valid login and no
 * global default instance.
 */
export function setupCamsTest() {
  let configFile = "";
  const startDir = process.cwd();
  const { env } = process;

  beforeAll(() => {
    camsServer.listen({ onUnhandledFrame: "error" });
    camsServer.events.on("request:start", ({ request }) => {
      camsRequests.push(`${request.method} ${new URL(request.url).pathname}`);
    });
  });

  beforeEach(async () => {
    configFile = join(tmpdir(), `aio-config-${randomUUID()}`);
    camsRequests.length = 0;

    projectDir = await mkdtemp(join(tmpdir(), "app-"));
    await writeProjectFiles(projectDir, APP_PROJECT);
    linkPackage(projectDir);
    await mkdir(join(projectDir, "src"));
    process.chdir(join(projectDir, "src"));

    vi.stubEnv("AIO_CONFIG_FILE", configFile);
    vi.stubEnv("AIO_PROJECT_ID", "project-1");
    vi.stubEnv("AIO_PROJECT_WORKSPACE_ID", "ws-1");
    vi.stubEnv("AIO_PROJECT_WORKSPACE_NAME", "Stage");
    vi.stubEnv("AIO_PROJECT_ORG_IMS__ORG__ID", ORG_ID);
    vi.stubEnv("AIO_IMS_CONTEXTS_CLI_ACCESS__TOKEN_TOKEN", TOKEN);
    vi.stubEnv(
      "AIO_IMS_CONTEXTS_CLI_ACCESS__TOKEN_EXPIRY",
      String(Date.now() + 3_600_000),
    );
    vi.stubEnv("AIO_COMMERCE_INSTANCE_URL", undefined);
    vi.stubEnv("AIO_COMMERCE_INSTANCE_ENV", undefined);
    vi.stubEnv("AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL", undefined);
    vi.stubEnv("AIO_CLI_ENV", undefined);
    vi.stubEnv("DEBUG", undefined);
    aioConfig.reload();
  });

  afterEach(async () => {
    camsServer.resetHandlers();
    // A command replaces `process.env`, so the stubs are undone on the object they were set on.
    process.env = env;
    vi.unstubAllEnvs();
    process.chdir(startDir);
    await rm(configFile, { force: true });
    await rm(projectDir, { force: true, recursive: true });
  });

  afterAll(() => camsServer.close());
}

/**
 * Stubs environment variables of aio's config and makes aio's config read them again, as a new
 * process would.
 */
export function stubAioConfigEnv(
  variables: Record<string, string | undefined>,
) {
  for (const [name, value] of Object.entries(variables)) {
    vi.stubEnv(name, value);
  }

  aioConfig.reload();
}

/** Serves `resolver` for the CAMS route, relative to the extension when it starts with `/`. */
export function serve(
  method: "delete" | "get" | "post",
  path: string,
  resolver: HttpResponseResolver,
) {
  const fullPath = path.startsWith("/v1/") ? path : `${EXTENSION_PATH}${path}`;
  camsServer.use(http[method](`${CAMS_URL}${fullPath}`, resolver));
}

/** Answers like CAMS refusing a request: a problem with the code and the details. */
export function problem(
  code: string,
  details: Record<string, unknown> = {},
  status = 409,
) {
  return HttpResponse.json(
    { code, detail: `Refused: ${code}`, ...details },
    { headers: { "content-type": "application/problem+json" }, status },
  );
}

/** Associates the workspace with `INSTANCE_URL`, a PaaS instance, as extension `ext-1`. */
export function serveAssociation() {
  serve("get", "/v1/workspaces/ws-1/extensions", () =>
    HttpResponse.json([extension("INSTALLED")]),
  );
}

/** Leaves the workspace without an association. */
export function serveNoAssociation() {
  serve("get", "/v1/workspaces/ws-1/extensions", () => HttpResponse.json([]));
}

/** A run as the app reports it through CAMS. */
export function run(
  id: string,
  status: "failed" | "in-progress" | "pending" | "succeeded",
  details: Record<string, unknown> = {},
) {
  return {
    id,
    startedAt: "2026-01-01T00:00:00Z",
    status,
    step: {
      children: [],
      id: "root",
      meta: { label: "Installation" },
      name: "installation",
      path: ["installation"],
      status,
    },
    ...details,
  };
}

/** A plan for review, without issues unless given. */
export function planPreview(id: string, issues: unknown[] = []) {
  return {
    plan: {
      id,
      issues,
      operation: "install",
      sourceVersion: null,
      targetVersion: "1.0.0",
    },
    result: {
      children: [],
      issues: [],
      meta: { label: "Installation" },
      name: "installation",
      path: ["installation"],
    },
    summary: { errors: 0, totalIssues: 0, warnings: 0 },
    valid: true,
  };
}

/** An extension on `INSTANCE_URL` with its status history, oldest entry first. */
export function extension(
  currentStatus: ExtensionStatus,
  history: { attemptId?: string; seq: number; status: ExtensionStatus }[] = [],
) {
  return {
    configuration: {
      appConfig: { metadata: { displayName: "My App", version: "1.0.0" } },
      icon: null,
      project: { id: "project-1" },
      status: history.map(({ attemptId = null, seq, status }) => ({
        attemptId,
        error: null,
        seq,
        source: "USER",
        status,
        timestamp: "2026-01-01T00:00:00Z",
        upgradeMode: null,
        userDisplayName: "Jane Doe",
        version: null,
      })),
      workspace: { id: "ws-1", name: "Stage" },
    },
    createdAt: "2026-01-01T00:00:00Z",
    currentStatus,
    currentVersion: "1.0.0",
    description: null,
    disabled: false,
    expiresAt: currentStatus === "UNASSOCIATED" ? "2026-02-01T00:00:00Z" : null,
    extId: "app-1",
    extName: "my-app",
    extensionPoints: [],
    id: "ext-1",
    name: "org-1-my-app",
    rowVersion: 1,
    scope: {
      commerceBaseUrl: INSTANCE_URL,
      commerceEnv: "paas",
      commerceId: "commerce-1",
      workspaceId: "ws-1",
      workspaceName: "Stage",
    },
    supportEmail: null,
    title: "My App",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}
