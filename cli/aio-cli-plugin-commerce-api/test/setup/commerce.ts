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

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createTempAioConfig } from "@adobe/aio-cli-lib-commerce/testing";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";

/** The token of aio's login in every test. */
export const TOKEN = "token-1";

/** The organization selected in aio in every test. */
export const ORG_ID = "org-1@AdobeOrg";

/** A PaaS instance's base URL, which every test has saved with an alias. */
export const PAAS_URL = "https://shop.example.com";

/** A PaaS instance's base URL that no test saves. */
export const UNSAVED_URL = "https://typo.example.com";

/** A SaaS instance's base URL. */
export const SAAS_URL = "https://na1.api.commerce.adobe.com/tenant-1";

/** The msw server that answers Commerce for every test of the file. */
export const commerce = setupServer();

/**
 * Runs every test of the file against an msw server for Commerce, in a new empty folder, with
 * aio logged in, `ORG_ID` selected, no instance selected and an alias for `PAAS_URL`. The msw server fails a request no
 * handler answers.
 *
 * @returns The running test's folder, in `folder`, its aio config, in `aioConfig`, and every
 * request Commerce got, in `requests`.
 */
export function setupCommerceTest() {
  const startDir = process.cwd();
  const requests: Request[] = [];
  let aioConfig: Awaited<ReturnType<typeof createTempAioConfig>>;
  let folder = "";

  beforeAll(() => {
    commerce.listen({ onUnhandledFrame: "error" });
    commerce.events.on("request:start", ({ request }) => {
      requests.push(request.clone());
    });
  });

  beforeEach(async () => {
    requests.length = 0;
    folder = await mkdtemp(join(tmpdir(), "aio-commerce-api-"));
    process.chdir(folder);
    aioConfig = await createTempAioConfig({
      config: { commerce: { aliases: { [ORG_ID]: { shop: PAAS_URL } } } },
      login: { token: TOKEN },
      org: { code: ORG_ID },
    });
  });

  afterEach(async () => {
    commerce.resetHandlers();
    process.chdir(startDir);
    await aioConfig.cleanup();
    await rm(folder, { force: true, recursive: true });
  });

  afterAll(() => commerce.close());

  return {
    get aioConfig() {
      return aioConfig;
    },
    get folder() {
      return folder;
    },
    requests,
  };
}
