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

import { parseOrThrow } from "@adobe/aio-commerce-lib-core/internal/validation";

import {
  EventSubscriptionCreateParamsSchema,
  EventSubscriptionDeleteParamsSchema,
  EventSubscriptionUpdateParamsSchema,
} from "./schema";

import type { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { HTTPError, Options } from "ky";
import type {
  EventSubscriptionCreateParams,
  EventSubscriptionDeleteParams,
  EventSubscriptionUpdateParams,
} from "./schema";
import type { CommerceEventSubscriptionManyResponse } from "./types";

/**
 * Gets all event subscriptions in the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#get-a-list-of-all-subscribed-events
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param fetchOptions - The {@link Options} to use to make the request.
 */
export async function getAllEventSubscriptions(
  httpClient: AdobeCommerceHttpClient,
  fetchOptions?: Options,
) {
  return httpClient
    .get("eventing/getEventSubscriptions", fetchOptions)
    .json<CommerceEventSubscriptionManyResponse>();
}

/**
 * Creates an event subscription in the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#subscribe-to-events
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to create the event subscription with.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function createEventSubscription(
  httpClient: AdobeCommerceHttpClient,
  params: EventSubscriptionCreateParams,
  fetchOptions?: Options,
) {
  const validatedParams = parseOrThrow(
    EventSubscriptionCreateParamsSchema,
    params,
  );

  const { force, ...event } = validatedParams;
  return httpClient
    .post("eventing/eventSubscribe", {
      ...fetchOptions,
      json: {
        event,
        force,
      },
    })
    .json()
    .then((_res) => {
      // The response is always `[]` which is basically `void`
      // We set this `then` to make the response type `void`
    });
}

/**
 * Updates an existing event subscription in the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 *
 * The Commerce update endpoint merges the provided `fields` and `rules` into the
 * existing subscription (keyed by field name and `field:operator` respectively);
 * it cannot remove entries. Callers reconciling toward a desired end state must
 * account for that (removals require re-subscribing the event).
 *
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#update-an-event-subscription
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to update the event subscription with.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function updateEventSubscription(
  httpClient: AdobeCommerceHttpClient,
  params: EventSubscriptionUpdateParams,
  fetchOptions?: Options,
): Promise<void> {
  const validatedParams = parseOrThrow(
    EventSubscriptionUpdateParamsSchema,
    params,
  );

  const { name, ...event } = validatedParams;
  return httpClient
    .put(`eventing/eventSubscribe/${name}`, {
      ...fetchOptions,
      json: { event },
    })
    .json()
    .then((_res) => {
      // The response mirrors the subscribe endpoint (`[]`); coerce to `void`.
    });
}

/**
 * Unsubscribes from an event in the Commerce instance bound to the given {@link AdobeCommerceHttpClient}.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#unsubscribe-from-events
 *
 * @param httpClient - The {@link AdobeCommerceHttpClient} to use to make the request.
 * @param params - The parameters to delete the event subscription with.
 * @param fetchOptions - The {@link Options} to use to make the request.
 *
 * @throws A {@link CommerceSdkValidationError} If the parameters are in the wrong format.
 * @throws An {@link HTTPError} If the status code is not 2XX.
 */
export async function deleteEventSubscription(
  httpClient: AdobeCommerceHttpClient,
  params: EventSubscriptionDeleteParams,
  fetchOptions?: Options,
): Promise<void> {
  const validatedParams = parseOrThrow(
    EventSubscriptionDeleteParamsSchema,
    params,
  );

  return httpClient
    .post(`eventing/eventUnsubscribe/${validatedParams.name}`, fetchOptions)
    .then((_res) => {
      // We set this `then` to make the response type `void`
    });
}
