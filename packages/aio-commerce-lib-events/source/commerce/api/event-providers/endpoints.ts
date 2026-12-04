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

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import { parseOrThrow } from "@adobe/aio-commerce-lib-core/internal/validation";

import {
  EventProviderCreateParamsSchema,
  EventProviderDeleteParamsSchema,
  EventProviderGetByIdParamsSchema,
  EventProviderUpdateParamsSchema,
} from "./schema";

import type { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import type { HTTPError, Options } from "ky";
import type {
  EventProviderCreateParams,
  EventProviderDeleteParams,
  EventProviderGetByIdParams,
  EventProviderUpdateParams,
} from "./schema";
import type {
  CommerceEventProviderManyResponse,
  CommerceEventProviderOneResponse,
} from "./types";

/**
 * Lists all event providers of the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#get-list-of-all-event-providers
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getAllEventProviders(
  httpClient: AdobeCommerceHttpClient,
  fetchOptions?: Options,
) {
  return httpClient
    .get("eventing/eventProvider", fetchOptions)
    .json<CommerceEventProviderManyResponse>();
}

/**
 * Gets the info of the event provider with the given ID of the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#get-event-provider-by-id
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to get the event provider by.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function getEventProviderById(
  httpClient: AdobeCommerceHttpClient,
  params: EventProviderGetByIdParams,
  fetchOptions?: Options,
) {
  const validatedParams = parseOrThrow(
    EventProviderGetByIdParamsSchema,
    params,
  );

  return httpClient
    .get(`eventing/eventProvider/${validatedParams.provider_id}`, fetchOptions)
    .json<CommerceEventProviderOneResponse>();
}

/**
 * Creates an event provider in the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#create-an-event-provider
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to create the event provider with.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function createEventProvider(
  httpClient: AdobeCommerceHttpClient,
  params: EventProviderCreateParams,
  fetchOptions?: Options,
) {
  const eventProvider = parseOrThrow(EventProviderCreateParamsSchema, params);

  return httpClient
    .post("eventing/eventProvider", {
      ...fetchOptions,
      json: { eventProvider },
    })
    .json<CommerceEventProviderOneResponse>();
}

/**
 * Updates an event provider in the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * Omitted `label`, `description` and `workspace_configuration` keep their stored values.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#update-an-event-provider
 *
 * Commerce looks the provider up by `id` (its numeric Commerce ID, not the I/O provider ID) and
 * overwrites `provider_id` and `instance_id` with the given values. Read the provider first and
 * pass its own `id`, `provider_id` and `instance_id`.
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to update the event provider with.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function updateEventProvider(
  httpClient: AdobeCommerceHttpClient,
  params: EventProviderUpdateParams,
  fetchOptions?: Options,
) {
  const eventProvider = parseOrThrow(EventProviderUpdateParamsSchema, params);
  return httpClient
    .put("eventing/eventProvider", {
      ...fetchOptions,
      json: { eventProvider },
    })
    .json<CommerceEventProviderOneResponse>();
}

/**
 * Deletes the event provider with the given ID from the Commerce instance.
 * All event subscriptions that use this provider must be deleted first.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#delete-event-provider
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to delete the event provider with.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function deleteEventProvider(
  httpClient: AdobeCommerceHttpClient,
  params: EventProviderDeleteParams,
  fetchOptions?: Options,
): Promise<void> {
  const validatedParams = parseOrThrow(EventProviderDeleteParamsSchema, params);

  return httpClient
    .delete(
      `eventing/eventProvider/${validatedParams.provider_id}`,
      fetchOptions,
    )
    .then((_res) => {
      // We set this `then` to make the response type `void`
    });
}
