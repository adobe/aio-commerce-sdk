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
import { Flags } from "@oclif/core";
import * as v from "valibot";

import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** `--instance` of a command that acts on the associated instance, which the flag only checks. */
export const associatedInstanceFlag = Flags.string({
  char: "i",
  description:
    "Fail unless the app is associated with this instance, given by its base URL, tenant id or alias.",
  helpValue: "<instance>",
});

/** `--instance` of a command that picks the instance to associate. */
export const instanceFlags = {
  instance: Flags.string({
    char: "i",
    description: "The instance's base URL, tenant id or alias.",
    helpValue: "<instance>",
  }),
};

const TRAILING_SLASHES = /\/+$/u;
const OrgIdSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());
const SourceSchema = v.picklist(["selector", "local", "global"]);
const GlobalSchema = v.optional(v.nullable(v.object({ baseUrl: v.string() })));

/**
 * The answer of the instance plugin's `commerce:instance:resolve` hook: the instance as
 * `aio commerce instance use` saves it, and where it came from, or `null` when none is saved. When
 * it doesn't come from the saved default, `global` is the saved default, or `null` when there is
 * none or it is invalid.
 */
export const ResolvedInstanceSchema = v.nullable(
  v.variant("type", [
    v.object({
      baseUrl: v.string(),
      global: GlobalSchema,
      orgId: OrgIdSchema,
      source: SourceSchema,
      tenantId: v.string(),
      type: v.literal("saas"),
    }),
    v.object({
      baseUrl: v.string(),
      global: GlobalSchema,
      orgId: OrgIdSchema,
      source: SourceSchema,
      type: v.literal("paas"),
    }),
  ]),
);

/** An instance the instance plugin resolved, and where it came from. */
export type ResolvedInstance = NonNullable<
  v.InferOutput<typeof ResolvedInstanceSchema>
>;

/** How people read where the instance a command acts on came from. */
export const SOURCES = {
  association: "associated with this workspace",
  global: "saved default",
  local: "associated with this workspace",
  selector: "--instance",
} as const;

/** Where the instance a command acts on came from. */
export type InstanceSource = keyof typeof SOURCES;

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
 * Checks that `--instance` names the instance the workspace is associated with.
 *
 * @param associated - The associated instance, with its URL as CAMS sent it.
 * @param selected - The instance that `--instance` names, as the instance plugin resolved it.
 *
 * @throws A {@link CommandError} If `--instance` names another instance.
 */
export function assertSameInstance(
  associated: CommerceInstance,
  selected: ResolvedInstance,
) {
  if (!isSameInstance(associated, selected.baseUrl)) {
    throw new CommandError({
      code: "instance-mismatch",
      hint: "Leave out --instance to use the associated instance. To move the app, run `aio commerce app unassociate`, then `aio commerce app associate --instance <instance>`.",
      message: `The workspace is associated with ${associated.baseUrl}, not ${selected.baseUrl}.`,
    });
  }
}
