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

import {
  booleanValueSchema,
  nonEmptyStringValueSchema,
  stringValueSchema,
} from "@adobe/aio-commerce-lib-core/internal/validation";
import * as v from "valibot";

/**
 * Regex for field names according to XSD fieldName pattern.
 * Field name can either contain only [a-zA-Z0-9_\-\.\[\]] or be set to *.
 */
const FIELD_NAME_REGEX = /^(?:[a-zA-Z0-9_\-.[\]]+|\*)$/u;

/**
 * Schema for field names.
 * Validates that the field name matches the XSD fieldName pattern:
 * can either contain only [a-zA-Z0-9_\-\.\[\]] or be set to *.
 */
function fieldNameSchema(propertyName: string) {
  return v.pipe(
    nonEmptyStringValueSchema(propertyName),
    v.regex(
      FIELD_NAME_REGEX,
      'Field name must contain only letters (a-z, A-Z), numbers (0-9), underscores (_), dashes (-), dots (.), and square brackets ([, ]), or be exactly "*"',
    ),
  );
}

function fieldsSchema(propertyName: string) {
  return v.array(
    v.object({
      name: fieldNameSchema(`${propertyName}[i].name`),
      source: v.optional(stringValueSchema(`${propertyName}[i].source`)),
    }),
    `Expected an array of objects with a 'name' property for the property "${propertyName}"`,
  );
}

/**
 * Schema for rule operator values.
 * Valid operators for Commerce event filtering rules.
 */
const OPERATORS = [
  "greaterThan",
  "lessThan",
  "equal",
  "regex",
  "in",
  "onChange",
] as const;
const ruleOperatorSchema = v.union(
  OPERATORS.map((op) => v.literal(op)),
  `Operator must be one of: ${OPERATORS.join(", ")}`,
);

function rulesSchema(propertyName: string) {
  return v.array(
    v.object({
      field: fieldNameSchema(`${propertyName}[i].field`),
      operator: ruleOperatorSchema,
      value: stringValueSchema(`${propertyName}[i].value`),
    }),
    `Expected an array of objects with 'field', 'operator', and 'value' properties for the property "${propertyName}"`,
  );
}

export const EventSubscriptionCreateParamsSchema = v.object({
  destination: v.optional(stringValueSchema("destination")),
  fields: fieldsSchema("fields"),

  force: v.optional(booleanValueSchema("force")),
  hipaa_audit_required: v.optional(booleanValueSchema("hipaa_audit_required")),
  name: stringValueSchema("name"),
  parent: v.optional(stringValueSchema("parent")),
  priority: v.optional(booleanValueSchema("priority")),

  provider_id: v.optional(stringValueSchema("provider_id")),
  rules: v.optional(rulesSchema("rules")),
});

export const EventSubscriptionUpdateParamsSchema = v.object({
  destination: v.optional(stringValueSchema("destination")),
  fields: fieldsSchema("fields"),

  hipaa_audit_required: v.optional(booleanValueSchema("hipaa_audit_required")),
  name: stringValueSchema("name"),
  parent: v.optional(stringValueSchema("parent")),
  priority: v.optional(booleanValueSchema("priority")),

  provider_id: v.optional(stringValueSchema("provider_id")),
  rules: v.optional(rulesSchema("rules")),
});

export const EventSubscriptionDeleteParamsSchema = v.object({
  name: stringValueSchema("name"),
});

/**
 * The schema of the parameters received by the POST `eventing/eventSubscribe` Commerce API endpoint.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#subscribe-to-events
 */
export type EventSubscriptionCreateParams = v.InferInput<
  typeof EventSubscriptionCreateParamsSchema
>;

/**
 * The schema of the parameters received by the PUT `eventing/eventSubscribe/:name` Commerce API endpoint.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#update-an-event-subscription
 */
export type EventSubscriptionUpdateParams = v.InferInput<
  typeof EventSubscriptionUpdateParamsSchema
>;

/**
 * The schema of the parameters received by the POST `eventing/eventUnsubscribe/:name` Commerce API endpoint.
 * @see https://developer.adobe.com/commerce/extensibility/events/api/#unsubscribe-from-events
 */
export type EventSubscriptionDeleteParams = v.InferInput<
  typeof EventSubscriptionDeleteParamsSchema
>;
