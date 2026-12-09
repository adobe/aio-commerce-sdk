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
import { readAioConfig } from "@adobe/aio-cli-lib-commerce/project";
import aioConfig from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import { describeInstance, KEY, readHookOrg } from "#cli/instance-hooks/bind";

/** The saved default, or `null` when there is none or it is not an instance. */
function readGlobalEntry() {
  const entry = v.safeParse(
    v.looseObject({ baseUrl: v.string() }),
    aioConfig.get(KEY, "global"),
  );

  return entry.success ? entry.output : null;
}

/**
 * The base URLs of the instances saved on this computer: the one `.aio` at `root` names, the saved
 * default and the aliases of the org selected in aio.
 */
async function readSavedUrls(root: string) {
  const entries = [
    readAioConfig(root, KEY)?.value,
    aioConfig.get(KEY, "global"),
  ].flatMap((entry) =>
    v.is(v.looseObject({ baseUrl: v.string() }), entry) ? [entry.baseUrl] : [],
  );
  const aliases = v.safeParse(
    v.record(v.string(), v.string()),
    aioConfig.get(`commerce.aliases.${await readHookOrg()}`, "global"),
  );

  return new Set<unknown>([
    ...entries,
    ...(aliases.success ? Object.values(aliases.output) : []),
  ]);
}

/**
 * The `commerce:instance:resolve` hook of `@adobe/aio-cli-plugin-commerce-instance`, which this
 * repository doesn't have, taking a selector only as a base URL: the selector, else the instance
 * `.aio` at `root` names, else the saved default. The answer has the saved default in `global`
 * unless it is the saved default, and says in `saved` whether the instance is saved on this
 * computer. With `checkOrg`, a saved instance must belong to the org selected in aio.
 */
export default async function resolve({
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

    const instance = await describeInstance(selector);

    return {
      ...instance,
      global: readGlobalEntry(),
      saved: (await readSavedUrls(root)).has(instance.baseUrl),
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

  if (checkOrg && entry.output.orgId !== (await readHookOrg())) {
    throw new CommandError({
      code: "org-mismatch",
      message: `The saved instance belongs to ${entry.output.orgId}, not to the organization aio is logged in to.`,
    });
  }

  const instance = { ...entry.output, saved: true, source: saved.source };

  return saved.source === "global"
    ? instance
    : { ...instance, global: readGlobalEntry() };
}
