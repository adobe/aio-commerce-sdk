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

import { stringValueSchema } from "@adobe/aio-commerce-lib-core/internal/validation";
import * as v from "valibot";

import { workspaceConfigurationSchema } from "#commerce/lib/schema";

export const EventProviderGetByIdParamsSchema = v.object({
  provider_id: stringValueSchema("provider_id"),
});

export const EventProviderCreateParamsSchema = v.object({
  description: v.optional(stringValueSchema("description")),
  instance_id: stringValueSchema("instance_id"),

  label: v.optional(stringValueSchema("label")),
  provider_id: stringValueSchema("provider_id"),
  workspace_configuration: v.optional(
    workspaceConfigurationSchema("workspace_configuration"),
  ),
});

export const EventProviderUpdateParamsSchema = v.object({
  description: v.optional(stringValueSchema("description")),
  id: v.pipe(
    v.number("Expected id to be a number"),
    v.integer("Expected id to be an integer"),
  ),
  instance_id: stringValueSchema("instance_id"),

  label: v.optional(stringValueSchema("label")),
  provider_id: stringValueSchema("provider_id"),
  workspace_configuration: v.optional(
    workspaceConfigurationSchema("workspace_configuration"),
  ),
});

export const EventProviderDeleteParamsSchema = v.object({
  provider_id: stringValueSchema("provider_id"),
});

/**
 * The schema of the parameters received by the GET `eventing/eventProvider/:id` Commerce API endpoint.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#get-event-provider-by-id
 */
export type EventProviderGetByIdParams = v.InferInput<
  typeof EventProviderGetByIdParamsSchema
>;

/**
 * The schema of the parameters received by the POST `eventing/eventProvider` Commerce API endpoint.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#create-an-event-provider
 */
export type EventProviderCreateParams = v.InferInput<
  typeof EventProviderCreateParamsSchema
>;

/**
 * The schema of the parameters received by the DELETE `eventing/eventProvider/:provider_id` Commerce API endpoint.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#delete-event-provider
 */
export type EventProviderUpdateParams = v.InferInput<
  typeof EventProviderUpdateParamsSchema
>;

export type EventProviderDeleteParams = v.InferInput<
  typeof EventProviderDeleteParamsSchema
>;
