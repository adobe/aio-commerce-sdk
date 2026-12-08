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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import {
  deleteAioConfig,
  readAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";
import aioConfig from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import type { JsonObject } from "type-fest";

// The hooks of `@adobe/aio-cli-plugin-commerce-instance`, which this repository doesn't have, as
// the tests register them. They keep its contract, but take a selector only as a base URL and
// never call Commerce Cloud Manager.

const KEY = "commerce.instance";
const SAAS_DOMAIN = ".api.commerce.adobe.com";
const TRAILING_SLASHES = /\/+$/u;

/** The instance a base URL names, with the org selected in aio. */
function describeInstance(url: string): JsonObject {
  const baseUrl = url.replace(TRAILING_SLASHES, "");
  const { hostname, pathname } = new URL(baseUrl);
  const orgId = v.parse(
    v.string(),
    aioConfig.get("console.org.code", "global"),
  );

  if (hostname.endsWith(SAAS_DOMAIN)) {
    return { baseUrl, orgId, tenantId: pathname.slice(1), type: "saas" };
  }

  return { baseUrl, orgId, type: "paas" };
}

/** `commerce:instance:resolve`: the selector, else the instance `.aio` at `root` names, else the saved default. */
export function resolve({
  root,
  selector,
}: {
  root: string;
  selector?: string;
}) {
  if (selector !== undefined) {
    if (!URL.canParse(selector)) {
      throw new CommandError({
        code: "invalid-instance",
        exit: "usage",
        message: `${selector} is not a base URL, a tenant id or an alias.`,
      });
    }

    return { ...describeInstance(selector), source: "selector" };
  }

  const saved = readAioConfig(root, KEY);

  return saved === undefined
    ? null
    : { ...v.parse(v.looseObject({}), saved.value), source: saved.source };
}

/** `commerce:instance:bind`: binds the instance at `baseUrl` in the `.aio` at `root`, or clears it. */
export async function bind({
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

  const instance = describeInstance(baseUrl);
  await writeAioConfig(root, KEY, instance);
  return instance;
}
