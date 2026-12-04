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

import aioConfig from "@adobe/aio-lib-core-config";
import { CommandError, EXIT_CODES } from "@aio-cli-plugin-commerce/core/errors";
import { Flags } from "@oclif/core";
import * as v from "valibot";

import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** `--instance` of a command that acts on the associated instance, which the flag only checks. */
export const associatedInstanceFlag = Flags.url({
  description:
    "Base URL of the Commerce instance. It must be the instance the workspace is associated with.",
  helpValue: "<base-url>",
});

/** `--instance` of a command that picks the instance to associate. */
export const instanceFlags = {
  instance: Flags.url({
    description:
      "Base URL of the Commerce instance. A SaaS URL ends with the tenant id.",
    helpValue: "<base-url>",
  }),
};

/** The instance to associate with: its base URL, its deployment type and, for SaaS, its tenant. */
export type SelectedInstance =
  | { baseUrl: string; env: "paas" }
  | { baseUrl: string; env: "saas"; tenantId: string };

/** The key of the global default instance in aio's config. */
const DEFAULT_INSTANCE_KEY = "commerce.instance";

/** The key of the IMS org selected in aio, which is the org aio is logged in to. */
const SELECTED_ORG_KEY = "console.org.code";

const SAAS_DOMAIN = "api.commerce.adobe.com";

// A region is two letters and a number, such as `na1`, so the domain's other hosts don't match.
// Production has no suffix.
const SAAS_HOST =
  /^[a-z]{2}\d+(?:-(?:qa|stage|sandbox))?\.api\.commerce\.adobe\.com$/u;

const TENANT_PATH = /^\/(?<tenantId>[\dA-Za-z-]+)$/u;
const SAAS_URL_EXAMPLE = "https://<region>.api.commerce.adobe.com/<tenant-id>";
const TRAILING_SLASHES = /\/+$/u;

const OrgIdSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());
const BaseUrlSchema = v.pipe(v.string(), v.url());

/** The global default instance, as `aio commerce instance use` saves it. */
const DefaultInstanceSchema = v.variant("type", [
  v.object({
    baseUrl: BaseUrlSchema,
    environment: v.picklist(["prod", "qa", "stage", "sandbox"]),
    orgId: OrgIdSchema,
    region: v.string(),
    tenantId: v.string(),
    type: v.literal("saas"),
  }),
  v.object({
    baseUrl: BaseUrlSchema,
    orgId: OrgIdSchema,
    type: v.literal("paas"),
  }),
]);

/** A base URL as the URL standard writes it, without a trailing slash. */
function normalizeBaseUrl(url: string) {
  return new URL(url).href.replace(TRAILING_SLASHES, "");
}

/**
 * Reads the instance a base URL names. A host under `api.commerce.adobe.com` is SaaS, and the
 * path of its base URL is the tenant id; any other host is PaaS.
 *
 * @param url - The base URL.
 *
 * @throws A {@link CommandError} If a SaaS host names no region, or the path is not a tenant id.
 */
function readInstanceUrl(url: URL): SelectedInstance {
  const baseUrl = normalizeBaseUrl(url.href);
  const { hostname, pathname } = new URL(baseUrl);

  if (hostname !== SAAS_DOMAIN && !hostname.endsWith(`.${SAAS_DOMAIN}`)) {
    return { baseUrl, env: "paas" };
  }

  if (!SAAS_HOST.test(hostname)) {
    throw new CommandError({
      code: "invalid-saas-host",
      exitCode: EXIT_CODES.USAGE,
      hint: `Use ${SAAS_URL_EXAMPLE}, or <region>-qa, <region>-stage or <region>-sandbox in place of <region> outside production.`,
      message: `${hostname} is not a Commerce SaaS API host.`,
    });
  }

  const tenantId = TENANT_PATH.exec(pathname)?.groups?.tenantId;

  if (tenantId === undefined) {
    throw new CommandError({
      code: "invalid-saas-tenant",
      exitCode: EXIT_CODES.USAGE,
      hint: `Use ${SAAS_URL_EXAMPLE}.`,
      message: "A SaaS base URL ends with the tenant id and nothing after it.",
    });
  }

  return { baseUrl, env: "saas", tenantId };
}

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
      exitCode: EXIT_CODES.USAGE,
      hint: "Run `aio console org select` first.",
      message: "No IMS org is selected in aio.",
    });
  }

  return org.output;
}

/**
 * Reads the global default instance from aio's config.
 *
 * @returns The instance, or `undefined` when no default is set.
 * @throws A {@link CommandError} If the default is invalid, no org is selected, or the default was
 * selected for another org.
 */
function readDefaultInstance(): SelectedInstance | undefined {
  const stored = aioConfig.get(DEFAULT_INSTANCE_KEY, "global");

  if (stored === undefined || stored === null) {
    return;
  }

  const parsed = v.safeParse(DefaultInstanceSchema, stored);

  if (!parsed.success) {
    throw new CommandError({
      code: "invalid-context",
      hint: "Select it again with `aio commerce instance use --instance <base-url>`.",
      message: "The default instance in aio's config is invalid.",
    });
  }

  const saved = parsed.output;
  const orgId = readSelectedOrg();

  if (saved.orgId !== orgId) {
    throw new CommandError({
      code: "org-mismatch",
      hint: "Pass --instance, or select an instance for the current org with `aio commerce instance use`.",
      message: `The default instance was selected for the org ${saved.orgId}, not for the selected org ${orgId}.`,
    });
  }

  const baseUrl = normalizeBaseUrl(saved.baseUrl);
  return saved.type === "saas"
    ? { baseUrl, env: "saas", tenantId: saved.tenantId }
    : { baseUrl, env: "paas" };
}

/**
 * Selects the instance for a new association: `--instance`, else the global default.
 *
 * @param flags - `--instance`, when given.
 *
 * @throws A {@link CommandError} If there is neither, or the one there is can't be used.
 */
export function selectInstance(flags: { instance?: URL }): SelectedInstance {
  if (flags.instance) {
    return readInstanceUrl(flags.instance);
  }

  const defaultInstance = readDefaultInstance();

  if (!defaultInstance) {
    throw new CommandError({
      code: "missing-input",
      exitCode: EXIT_CODES.USAGE,
      hint: "Pass --instance, or select a default with `aio commerce instance use`.",
      message: "No Commerce instance to associate with.",
    });
  }

  return defaultInstance;
}

/**
 * Checks that `--instance`, when given, names the instance the workspace is associated with,
 * ignoring a trailing slash and the case of the host.
 *
 * @param associated - The associated instance, with its URL as CAMS sent it.
 * @param flag - `--instance`, when given.
 *
 * @throws A {@link CommandError} If the flag names another instance.
 */
export function assertSameInstance(
  associated: CommerceInstance,
  flag: URL | undefined,
) {
  const flagUrl = flag && normalizeBaseUrl(flag.href);
  // CAMS stores the URL without validating it, so a URL that doesn't parse is compared as it is.
  const associatedUrl = URL.canParse(associated.baseUrl)
    ? normalizeBaseUrl(associated.baseUrl)
    : associated.baseUrl;

  if (flagUrl && flagUrl !== associatedUrl) {
    throw new CommandError({
      code: "instance-mismatch",
      hint: "Leave out --instance to use the associated instance. To move the app, run `aio commerce app unassociate`, then `aio commerce app associate --instance <base-url>`.",
      message: `The workspace is associated with ${associated.baseUrl}, not ${flagUrl}.`,
    });
  }
}
