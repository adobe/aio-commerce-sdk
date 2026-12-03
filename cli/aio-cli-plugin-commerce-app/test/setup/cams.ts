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
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import aioConfig from "@adobe/aio-lib-core-config";
import { camsHandler } from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";

import { extension, ORG_ID, TOKEN } from "#test/fixtures/cams";
import { APP_PROJECT, createProject } from "#test/fixtures/project";

export const camsServer = setupServer();

/** The `method path` of every request CAMS got, in order. */
export const camsRequests: string[] = [];

/**
 * Runs every test of the file against an msw server for CAMS, in the `src` folder of a new
 * {@link APP_PROJECT} with the packed lib-app linked.
 *
 * aio's config comes from environment variables: a workspace, a valid login and no global default
 * instance.
 *
 * @returns The folder of the running test's project, in `projectDir`.
 */
export function setupCamsTest() {
  const startDir = process.cwd();
  let configFile = "";
  let projectDir = "";

  beforeAll(() => {
    camsServer.listen({ onUnhandledFrame: "error" });
    camsServer.events.on("request:start", ({ request }) => {
      camsRequests.push(`${request.method} ${new URL(request.url).pathname}`);
    });
  });

  beforeEach(async () => {
    configFile = join(tmpdir(), `aio-config-${randomUUID()}`);
    camsRequests.length = 0;
    projectDir = await createProject(APP_PROJECT);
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
    aioConfig.reload();
  });

  afterEach(async () => {
    camsServer.resetHandlers();
    process.chdir(startDir);
    await rm(configFile, { force: true });
    await rm(projectDir, { force: true, recursive: true });
  });

  afterAll(() => camsServer.close());

  return {
    get projectDir() {
      return projectDir;
    },
  };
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

/** Associates the workspace with `INSTANCE_URL`, a PaaS instance, as extension `ext-1`. */
export function serveAssociation() {
  camsServer.use(
    camsHandler("get", "/v1/workspaces/ws-1/extensions", () =>
      HttpResponse.json([extension("INSTALLED")]),
    ),
  );
}

/** Leaves the workspace without an association. */
export function serveNoAssociation() {
  camsServer.use(
    camsHandler("get", "/v1/workspaces/ws-1/extensions", () =>
      HttpResponse.json([]),
    ),
  );
}
