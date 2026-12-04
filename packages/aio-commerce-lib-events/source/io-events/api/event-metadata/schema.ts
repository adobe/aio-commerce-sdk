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

const BASE64_ENCODED_STRING_REGEX = /^[A-Za-z0-9+/]*={0,2}$/u;
const BASE64_ENCODED_STRING_LENGTH_REMAINDER = 4;

function isBase64EncodedString(value: string) {
  return (
    BASE64_ENCODED_STRING_REGEX.test(value) &&
    value.length % BASE64_ENCODED_STRING_LENGTH_REMAINDER === 0
  );
}

function encodeToBase64(value: string) {
  return Buffer.from(value).toString("base64");
}

function tryDecodeFromBase64(value: string) {
  if (isBase64EncodedString(value)) {
    return Buffer.from(value, "base64").toString("utf-8");
  }

  return value;
}

function sampleEventTemplateSchema(fieldName: string) {
  return v.pipe(
    // Input Format (JSON String or Object or Array)
    v.union([
      v.pipe(
        // Sample event templates should be strings (encoded or not) (containing valid JSON data)
        stringValueSchema(fieldName),
        v.transform(tryDecodeFromBase64),
        v.parseJson(
          undefined,
          `Expected valid JSON string for property '${fieldName}'`,
        ),

        // After checking if valid, ensure it's an object
        v.record(v.string(), v.unknown()),
      ),

      v.record(v.string(), v.unknown()),
      v.array(v.unknown()),
    ]),

    // Output Format (JSON String)
    v.stringifyJson(
      undefined,
      `Expected valid JSON data for property '${fieldName}'`,
    ),

    // Encoded to Base64
    v.transform(encodeToBase64),
  );
}

/** The schema of the parameters received by the GET `providers/:id/eventmetadata` Adobe I/O Events API endpoint. */
export const GetAllEventMetadataForProviderSchema = v.object({
  providerId: stringValueSchema("providerId"),
});

/** The schema of the parameters received by the GET `providers/:id/eventmetadata/:code` Adobe I/O Events API endpoint. */
export const GetEventMetadataForEventAndProviderSchema = v.object({
  eventCode: stringValueSchema("eventCode"),
  providerId: stringValueSchema("providerId"),
});

/** The schema of the parameters received by the POST `providers/:id/eventmetadata` Adobe I/O Events API endpoint. */
export const CreateEventMetadataForProviderSchema = v.object({
  consumerOrgId: stringValueSchema("consumerOrgId"),
  description: stringValueSchema("description"),
  eventCode: stringValueSchema("eventCode"),

  label: stringValueSchema("label"),
  projectId: stringValueSchema("projectId"),
  providerId: stringValueSchema("providerId"),
  sampleEventTemplate: v.optional(
    sampleEventTemplateSchema("sampleEventTemplate"),
  ),
  workspaceId: stringValueSchema("workspaceId"),
});

/**
 * The schema of the parameters received by the GET `providers/:id/eventmetadata` Adobe I/O Events API endpoint.
 * @see https://developer.adobe.com/events/docs/api#operation/getByProviderId
 */
export const UpdateEventMetadataForProviderSchema =
  CreateEventMetadataForProviderSchema;

export type GetAllEventMetadataForProviderParams = v.InferInput<
  typeof GetAllEventMetadataForProviderSchema
>;

/**
 * The schema of the parameters received by the GET `providers/:id/eventmetadata/:code` Adobe I/O Events API endpoint.
 * @see https://developer.adobe.com/events/docs/api#operation/getByProviderIdAndEventCode
 */
export type GetEventMetadataForEventAndProviderParams = v.InferInput<
  typeof GetEventMetadataForEventAndProviderSchema
>;

/** The schema of the parameters received by the DELETE `providers/:id/eventmetadata/:code` Adobe I/O Events API endpoint. */
export const DeleteEventMetadataForProviderSchema = v.object({
  consumerOrgId: stringValueSchema("consumerOrgId"),
  eventCode: stringValueSchema("eventCode"),
  projectId: stringValueSchema("projectId"),
  providerId: stringValueSchema("providerId"),
  workspaceId: stringValueSchema("workspaceId"),
});

/**
 * The schema of the parameters received by the POST `providers/:id/eventmetadata` Adobe I/O Events API endpoint.
 * @see https://developer.adobe.com/events/docs/api#operation/postEventMetadata
 */
export type CreateEventMetadataForProviderParams = v.InferInput<
  typeof CreateEventMetadataForProviderSchema
>;

/**
 * The schema of the parameters received by the DELETE `providers/:id/eventmetadata/:code` Adobe I/O Events API endpoint.
 * @see https://developer.adobe.com/events/docs/api#operation/deleteEventMetadata
 */
export type UpdateEventMetadataForProviderParams = v.InferInput<
  typeof UpdateEventMetadataForProviderSchema
>;

export type DeleteEventMetadataForProviderParams = v.InferInput<
  typeof DeleteEventMetadataForProviderSchema
>;
