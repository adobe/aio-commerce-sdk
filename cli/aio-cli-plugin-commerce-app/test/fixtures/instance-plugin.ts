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

import { CommandError, readSelectedOrg } from "@adobe/aio-cli-lib-commerce";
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
  const orgId = readSelectedOrg();

  if (hostname.endsWith(SAAS_DOMAIN)) {
    return { baseUrl, orgId, tenantId: pathname.slice(1), type: "saas" };
  }

  return { baseUrl, orgId, type: "paas" };
}

/** The saved default, or `null` when there is none or it is not an instance. */
function readGlobalEntry() {
  const entry = v.safeParse(
    v.looseObject({ baseUrl: v.string() }),
    aioConfig.get(KEY, "global"),
  );

  return entry.success ? entry.output : null;
}

/**
 * `commerce:instance:resolve`: the selector, else the instance `.aio` at `root` names, else the
 * saved default. The answer has the saved default in `global` unless it is the saved default. With
 * `checkOrg`, a saved instance must belong to the org selected in aio.
 */
export function resolve({
  checkOrg = false,
  root,
  selector,
}: {
  checkOrg?: boolean;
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

    return {
      ...describeInstance(selector),
      global: readGlobalEntry(),
      source: "selector",
    };
  }

  const saved = readAioConfig(root, KEY);

  if (saved === undefined) {
    return null;
  }

  const entry = v.safeParse(
    v.looseObject({ baseUrl: v.string(), orgId: v.string() }),
    saved.value,
  );

  if (!entry.success) {
    throw new CommandError({
      code: "invalid-context",
      message: "The saved instance is invalid.",
      next: [
        saved.source === "local"
          ? {
              command: ["aio", "config", "delete", KEY, "--local"],
              label: "Remove the invalid entry from .aio",
            }
          : {
              command: ["aio", "commerce", "instance", "use", "<instance>"],
              label: "Select an instance again",
            },
      ],
    });
  }

  if (checkOrg && entry.output.orgId !== readSelectedOrg()) {
    throw new CommandError({
      code: "org-mismatch",
      message: `The saved instance belongs to ${entry.output.orgId}, not to the organization aio is logged in to.`,
    });
  }

  const instance = { ...entry.output, source: saved.source };

  return saved.source === "global"
    ? instance
    : { ...instance, global: readGlobalEntry() };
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
