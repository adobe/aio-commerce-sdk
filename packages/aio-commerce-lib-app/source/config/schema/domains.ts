/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import * as v from "valibot";

import { AdminUiSchema, hasAdminUi } from "./admin-ui";
import {
  hasBusinessConfig,
  hasBusinessConfigSchema,
  SchemaBusinessConfig,
} from "./business-configuration";
import {
  EventingSchema,
  hasCommerceEvents,
  hasExternalEvents,
} from "./eventing";
import {
  hasCustomInstallation,
  hasCustomInstallationSteps,
  InstallationSchema,
} from "./installation";
import { hasMetadata, MetadataSchema } from "./metadata";
import { hasWebhooks, WebhooksSchema } from "./webhooks";

import type { AnyCommerceAppConfig } from "./app";

/** The individual validatable domains of the app config. */
export const CommerceAppConfigSchemas = {
  adminUi: AdminUiSchema,
  businessConfig: SchemaBusinessConfig,

  "businessConfig.schema": v.unwrap(SchemaBusinessConfig.entries.schema),
  eventing: EventingSchema,
  "eventing.commerce": v.unwrap(EventingSchema.entries.commerce),
  "eventing.external": v.unwrap(EventingSchema.entries.external),
  installation: InstallationSchema,
  "installation.customInstallationSteps": v.unwrap(
    InstallationSchema.entries.customInstallationSteps,
  ),
  metadata: MetadataSchema,
  webhooks: WebhooksSchema,
} as const;

/** Individual validatable domains of the commerce app config. */
export type CommerceAppConfigDomain = keyof typeof CommerceAppConfigSchemas;

/** Every domain of the commerce app config. */
// SAFETY: Object.keys returns the keys of CommerceAppConfigSchemas, which TypeScript widens to string.
export const COMMERCE_APP_CONFIG_DOMAINS = Object.freeze(
  Object.keys(CommerceAppConfigSchemas),
) as readonly CommerceAppConfigDomain[];

/**
 * Get the config domains that are present in the config.
 * @param config - The configuration to check.
 */
export function getConfigDomains(
  config: AnyCommerceAppConfig,
): Set<CommerceAppConfigDomain> {
  const withCommerceEvents = hasCommerceEvents(config);
  const withExternalEvents = hasExternalEvents(config);

  const domains: Record<CommerceAppConfigDomain, boolean> = {
    adminUi: hasAdminUi(config),
    businessConfig: hasBusinessConfig(config),

    "businessConfig.schema": hasBusinessConfigSchema(config),
    eventing: withCommerceEvents || withExternalEvents,
    "eventing.commerce": withCommerceEvents,
    "eventing.external": withExternalEvents,
    installation: hasCustomInstallation(config),
    "installation.customInstallationSteps": hasCustomInstallationSteps(config),
    metadata: hasMetadata(config),
    webhooks: hasWebhooks(config),
  };

  const domainsList = Object.entries(domains)
    .filter(([_, value]) => value)
    .map(([key]) => key as CommerceAppConfigDomain);

  return new Set<CommerceAppConfigDomain>(domainsList);
}

/**
 * Check if the config has a specific domain.
 * @param config - The configuration to check.
 * @param domain - The domain to check.
 */
export function hasConfigDomain(
  config: AnyCommerceAppConfig,
  domain: CommerceAppConfigDomain,
): boolean {
  return getConfigDomains(config).has(domain);
}
