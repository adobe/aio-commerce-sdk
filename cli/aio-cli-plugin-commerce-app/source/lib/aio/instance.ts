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

import { CommandError, INSTANCE_SOURCES } from "@adobe/aio-cli-lib-commerce";
import { formatInstance } from "@adobe/aio-cli-lib-commerce/output";
import * as v from "valibot";

import { operationCommand } from "#lib/lifecycle/run";

import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

const TRAILING_SLASHES = /\/+$/u;
const GlobalSchema = v.optional(
  v.nullable(
    v.object({
      baseUrl: v.string(),
      name: v.optional(v.string()),
      tenantId: v.optional(v.string()),
    }),
  ),
);

/**
 * The answer of the instance plugin's `commerce:instance:resolve` hook, as far as the plugin reads
 * it: the instance, its aliases, its name when the saved entry has one, its tenant id when it is
 * SaaS, its organization and where it came from, or `null` when none is saved. When it doesn't
 * come from the saved default, `global` is the saved default, or `null` when there is none or it
 * is invalid.
 */
export const ResolvedInstanceSchema = v.nullable(
  v.object({
    aliases: v.optional(v.array(v.string()), []),
    baseUrl: v.string(),
    global: GlobalSchema,
    name: v.optional(v.string()),
    orgId: v.optional(v.string()),
    source: v.picklist(["selector", "local", "global"]),
    tenantId: v.optional(v.string()),
    type: v.picklist(["saas", "paas"]),
  }),
);

/** An instance the instance plugin resolved, and where it came from. */
export type ResolvedInstance = NonNullable<
  v.InferOutput<typeof ResolvedInstanceSchema>
>;

/**
 * How people read where the instance a command acts on came from: core's labels, and the
 * workspace's association, which only this plugin reads.
 */
export const SOURCES = {
  ...INSTANCE_SOURCES,
  association: "associated with this workspace",
  removed: "removed association of this workspace",
} as const;

/** A base URL as the URL standard writes it, without a trailing slash. */
function normalizeBaseUrl(url: string) {
  return new URL(url).href.replace(TRAILING_SLASHES, "");
}

/**
 * Whether a base URL names the instance the workspace is associated with, ignoring a trailing
 * slash and the case of the host.
 *
 * @param associated - The associated instance, with its URL as CAMS sent it.
 * @param baseUrl - The base URL, as the instance plugin resolved it.
 */
export function isSameInstance(associated: CommerceInstance, baseUrl: string) {
  // CAMS stores the URL without validating it, so a URL that doesn't parse is compared as it is.
  const associatedUrl = URL.canParse(associated.baseUrl)
    ? normalizeBaseUrl(associated.baseUrl)
    : associated.baseUrl;

  return normalizeBaseUrl(baseUrl) === associatedUrl;
}

/**
 * Names an instance in a message, a prompt or a receipt, as core's `formatInstance` does, with the
 * aliases, name and tenant id of the first resolved instance, or saved default, that is the same
 * instance. An instance none of them is named by its base URL alone.
 *
 * @param instance - The instance, such as the one the workspace is associated with.
 * @param known - The instances the instance plugin resolved, with what it knows about them.
 */
export function nameInstance(
  instance: { baseUrl: string },
  ...known: (ResolvedInstance | null | undefined)[]
) {
  const candidates = known.flatMap((resolved) =>
    resolved ? [resolved, ...(resolved.global ? [resolved.global] : [])] : [],
  );
  const same = candidates.find(
    ({ baseUrl }) =>
      URL.canParse(baseUrl) &&
      URL.canParse(instance.baseUrl) &&
      normalizeBaseUrl(baseUrl) === normalizeBaseUrl(instance.baseUrl),
  );

  return formatInstance(same ?? { baseUrl: instance.baseUrl });
}

/**
 * Checks that `--instance` names the instance the workspace is associated with.
 *
 * @param associated - The associated instance, with its URL as CAMS sent it.
 * @param selected - The instance that `--instance` names, as the instance plugin resolved it.
 * @param appArgs - The association's `appArgs`.
 * @param known - The associated instance as the instance plugin resolved it, which names it.
 *
 * @throws A {@link CommandError} If `--instance` names another instance.
 */
export function assertSameInstance(
  associated: CommerceInstance,
  selected: ResolvedInstance,
  appArgs: readonly string[],
  known?: ResolvedInstance | null,
) {
  if (!isSameInstance(associated, selected.baseUrl)) {
    throw new CommandError({
      code: "instance-mismatch",
      hint: "Leave out --instance to use the associated instance.",
      message: `The workspace is associated with ${nameInstance(associated, selected, known)}, not ${nameInstance(selected, selected)}.`,
      next: [
        {
          command: operationCommand("uninstall", [], appArgs),
          label: "To move the app, uninstall it and remove the association",
        },
        {
          command: [
            "aio",
            "commerce",
            "app",
            "associate",
            "--instance",
            "<instance>",
          ],
          label: "Then associate the workspace with the other instance",
        },
      ],
    });
  }
}
