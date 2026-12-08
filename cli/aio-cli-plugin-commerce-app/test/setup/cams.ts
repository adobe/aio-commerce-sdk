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

import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

import {
  readAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";
import { createTempAioConfig } from "@adobe/aio-cli-lib-commerce/testing";
import aioConfig from "@adobe/aio-lib-core-config";
import { createCamsHandler } from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";

import { extension, INSTANCE_URL, ORG_ID, TOKEN } from "#test/fixtures/cams";
import { APP_PROJECT, createProject } from "#test/fixtures/project";

/** The environment `vi.stubEnv` changes. */
const STUBBED_ENV = process.env;

/** The msw server that answers CAMS for every test of the file. */
export const camsServer = setupServer();

/** The `method path` of every request CAMS got, in order. */
export const camsRequests: string[] = [];

/**
 * Runs every test of the file against an msw server for CAMS, in the `src` folder of a new
 * {@link APP_PROJECT} with the packed lib-app linked.
 *
 * aio's config has a valid login and the workspace's org selected in a temporary global config
 * file, and the workspace in environment variables.
 *
 * @returns The folder of the running test's project, in `projectDir`, and its aio config, in
 * `aioConfig`.
 */
export function setupCamsTest() {
  const startDir = process.cwd();
  let tempConfig: Awaited<ReturnType<typeof createTempAioConfig>>;
  let projectDir = "";

  beforeAll(() => {
    camsServer.listen({ onUnhandledFrame: "error" });
    camsServer.events.on("request:start", ({ request }) => {
      camsRequests.push(`${request.method} ${new URL(request.url).pathname}`);
    });
  });

  beforeEach(async () => {
    camsRequests.length = 0;
    projectDir = await createProject(APP_PROJECT);
    await mkdir(join(projectDir, "src"));
    process.chdir(join(projectDir, "src"));

    tempConfig = await createTempAioConfig({
      login: { token: TOKEN },
      org: { code: ORG_ID },
    });
    vi.stubEnv("AIO_PROJECT_ID", "project-1");
    vi.stubEnv("AIO_PROJECT_ORG_IMS__ORG__ID", ORG_ID);
    vi.stubEnv("AIO_PROJECT_WORKSPACE_ID", "ws-1");
    vi.stubEnv("AIO_PROJECT_WORKSPACE_NAME", "Stage");
  });

  afterEach(async () => {
    camsServer.resetHandlers();
    // Out of the project, so the reload in cleanup doesn't load its dot-env file again.
    process.chdir(startDir);
    // The stubs are undone on the original process.env, not on a copy aio's config made.
    process.env = STUBBED_ENV;
    vi.unstubAllEnvs();
    await tempConfig.cleanup();
    await rm(projectDir, { force: true, recursive: true });
  });

  afterAll(() => camsServer.close());

  return {
    get projectDir() {
      return projectDir;
    },
    get aioConfig() {
      return tempConfig;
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
  // aio's config replaces process.env with a copy when it loads an app project's dot-env file.
  process.env = STUBBED_ENV;

  for (const [name, value] of Object.entries(variables)) {
    vi.stubEnv(name, value);
  }

  aioConfig.reload();
}

/** Associates the workspace with `INSTANCE_URL`, a PaaS instance, as extension `ext-1`. */
export function serveAssociation() {
  camsServer.use(
    createCamsHandler("get", "/v1/workspaces/ws-1/extensions", () =>
      HttpResponse.json([extension("INSTALLED")]),
    ),
  );
}

/** Leaves the workspace without an association. */
export function serveNoAssociation() {
  camsServer.use(
    createCamsHandler("get", "/v1/workspaces/ws-1/extensions", () =>
      HttpResponse.json([]),
    ),
  );
}

/**
 * Binds a PaaS instance in the `.aio` of the project, as `associate` does through the instance
 * plugin.
 *
 * @param projectDir - The project's folder.
 * @param baseUrl - The instance's base URL, `INSTANCE_URL` by default.
 */
export async function bindProject(projectDir: string, baseUrl = INSTANCE_URL) {
  await writeAioConfig(projectDir, "commerce.instance", {
    baseUrl,
    orgId: ORG_ID,
    type: "paas",
  });
}

/**
 * The base URL of the instance bound in the `.aio` of the project, or `undefined` when none is.
 *
 * @param projectDir - The project's folder.
 */
export function readBinding(projectDir: string) {
  const saved = readAioConfig(projectDir, "commerce.instance.baseUrl");
  return saved?.source === "local" ? saved.value : undefined;
}
