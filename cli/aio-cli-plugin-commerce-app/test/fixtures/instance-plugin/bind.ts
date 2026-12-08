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

import { readSelectedOrg, readToken } from "@adobe/aio-cli-lib-commerce";
import {
  deleteAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";

import type { JsonObject } from "type-fest";

/** The key of aio's config that holds the selected instance. */
export const KEY = "commerce.instance";

const SAAS_DOMAIN = ".api.commerce.adobe.com";
const TRAILING_SLASHES = /\/+$/u;

/** The org selected in aio, read as the instance plugin's hooks read it, without starting a login. */
export async function readHookOrg() {
  return await readSelectedOrg(
    async () =>
      await readToken({
        stderr: process.stderr,
        interactive: false,
        login: false,
      }),
  );
}

/** The instance a base URL names, with the org selected in aio. */
export async function describeInstance(url: string): Promise<JsonObject> {
  const baseUrl = url.replace(TRAILING_SLASHES, "");
  const { hostname, pathname } = new URL(baseUrl);
  const orgId = await readHookOrg();

  if (hostname.endsWith(SAAS_DOMAIN)) {
    return { baseUrl, orgId, tenantId: pathname.slice(1), type: "saas" };
  }

  return { baseUrl, orgId, type: "paas" };
}

/**
 * The `commerce:instance:bind` hook of `@adobe/aio-cli-plugin-commerce-instance`, which this
 * repository doesn't have, without the Commerce Cloud Manager lookup: binds the instance at
 * `baseUrl` in the `.aio` at `root`, or clears it.
 */
export default async function bind({
  baseUrl,
  root,
}: {
  baseUrl: string | null;
  root: string;
}) {
  if (baseUrl === null) {
    deleteAioConfig(root, KEY);
    return null;
  }

  const instance = await describeInstance(baseUrl);
  await writeAioConfig(root, KEY, instance);
  return instance;
}
