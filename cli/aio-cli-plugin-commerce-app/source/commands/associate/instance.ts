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
import aioConfig from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import type { ResolvedInstance } from "#lib/aio/instance";

/** The key of the IMS org selected in aio, which is the org aio is logged in to. */
const SELECTED_ORG_KEY = "console.org.code";

const OrgIdSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

/**
 * Reads the IMS org selected in aio's global config.
 *
 * @throws A {@link CommandError} If no org is selected.
 */
function readSelectedOrg() {
  const org = v.safeParse(
    OrgIdSchema,
    aioConfig.get(SELECTED_ORG_KEY, "global"),
  );

  if (!org.success) {
    throw new CommandError({
      code: "org-required",
      exit: "usage",
      hint: "Run `aio console org select` first.",
      message: "No IMS org is selected in aio.",
    });
  }

  return org.output;
}

/**
 * Checks the instance to associate with: there is one, and it belongs to the org selected in aio.
 *
 * @param resolved - The instance the instance plugin resolved, or `null` when none is saved.
 *
 * @throws A {@link CommandError} If there is no instance, no org is selected, or the instance was
 * saved for another org.
 */
export function requireInstance(resolved: ResolvedInstance | null) {
  if (!resolved) {
    throw new CommandError({
      code: "missing-input",
      exit: "usage",
      hint: "Pass --instance, or select a default with `aio commerce instance use <instance>`.",
      message: "No Commerce instance to associate with.",
    });
  }

  const orgId = readSelectedOrg();

  if (resolved.orgId !== orgId) {
    throw new CommandError({
      code: "org-mismatch",
      hint: "Pass --instance, or select an instance for the current org with `aio commerce instance use <instance>`.",
      message: `The instance ${resolved.baseUrl} was saved for the org ${resolved.orgId}, not for the selected org ${orgId}.`,
    });
  }

  return resolved;
}
