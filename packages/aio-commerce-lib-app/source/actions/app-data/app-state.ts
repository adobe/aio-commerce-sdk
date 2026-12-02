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

import { buildErrorResponse } from "@adobe/aio-commerce-lib-core/responses";
import { init as initState } from "@adobe/aio-lib-state";
import * as v from "valibot";

import type {
  AdobeState,
  AdobeStateGetReturnValue,
} from "@adobe/aio-lib-state";

/** The regions supported by `aio-lib-state`. */
export const STATE_REGIONS = ["amer", "emea", "apac", "aus"] as const;

/** A supported `aio-lib-state` region. */
export type StateRegion = (typeof STATE_REGIONS)[number];

/** The most keys returned by a single listing. */
export const MAX_STATE_KEYS = 5000;

/** The longest TTL accepted by `aio-lib-state` (365 days). */
export const MAX_STATE_TTL_SECONDS = 60 * 60 * 24 * 365;

const MAX_KEY_SIZE = 1024;

const HTTP_BAD_REQUEST = 400;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_BAD_GATEWAY = 502;
const HTTP_SERVICE_UNAVAILABLE = 503;

/** An optional `aio-lib-state` region. */
export const StateRegionSchema = v.optional(v.picklist(STATE_REGIONS));

/** A state key, as accepted by `aio-lib-state`. */
export const StateKeySchema = v.pipe(
  v.string(),
  v.regex(
    new RegExp(`^[a-zA-Z0-9-_.]{1,${MAX_KEY_SIZE}}$`, "u"),
    "Keys only accept letters, numbers, '-', '_' and '.'",
  ),
);

/** A glob pattern to match state keys, as accepted by `aio-lib-state`. */
export const StateMatchSchema = v.pipe(
  v.string(),
  v.regex(
    new RegExp(`^[a-zA-Z0-9-_.*]{1,${MAX_KEY_SIZE}}$`, "u"),
    "Patterns only accept letters, numbers, '-', '_', '.' and '*'",
  ),
);

/** A TTL in seconds, as accepted by `aio-lib-state`. */
export const StateTtlSchema = v.pipe(
  v.number(),
  v.integer(),
  v.minValue(1),
  v.maxValue(MAX_STATE_TTL_SECONDS),
);

// See: https://developer.adobe.com/app-builder/docs/guides/runtime_guides/reference_docs/multiple-regions
const OW_REGIONS: Record<string, StateRegion> = {
  "ap-northeast-1": "apac",
  "ap-southeast-2": "aus",
  "eu-west-1": "emea",
  "us-east-1": "amer",
};

/**
 * Resolves the region the SDK uses by default, from where the action runs.
 * Mirrors the default of `@adobe/aio-commerce-lib-config`, so both see the same state.
 */
export function resolveDefaultStateRegion(): StateRegion {
  const owRegion = process.env.__OW_REGION;
  return (owRegion && OW_REGIONS[owRegion]) || "amer";
}

const states = new Map<StateRegion, Promise<AdobeState>>();

/**
 * Gets (or lazily initializes) the state client of a region, like `@adobe/aio-commerce-lib-config`.
 * @param region - The region.
 */
export function getAppState(region: StateRegion) {
  let state = states.get(region);
  if (!state) {
    state = initState({ region });
    // A failed init must not be cached, so a later request can retry.
    state.catch(() => states.delete(region));
    states.set(region, state);
  }

  return state;
}

/**
 * Gets the state client of the requested region or, when none is requested, of the default region.
 * `aio-lib-state` only accepts `amer` on stage, so a default region that can't initialize falls back to `amer`.
 * @param region - The requested region, if any.
 * @returns The resolved region and its state client.
 */
export async function resolveAppState(region?: StateRegion) {
  if (region) {
    return { region, state: await getAppState(region) };
  }

  const defaultRegion = resolveDefaultStateRegion();
  try {
    return { region: defaultRegion, state: await getAppState(defaultRegion) };
  } catch (error) {
    if (defaultRegion === "amer") {
      throw error;
    }

    return { region: "amer" as const, state: await getAppState("amer") };
  }
}

/** Clears the cached state clients. Only meant for tests. */
export function resetAppStates() {
  states.clear();
}

/**
 * Reads a state value, with its expiration.
 * @param state - The state client.
 * @param key - The key to read.
 * @returns The value and its ISO expiration, or `null` when the key doesn't exist.
 */
export async function readStateValue(
  state: AdobeState,
  key: string,
): Promise<{ expiration: string | null; value: string } | null> {
  // `get` resolves to `undefined` for a missing key, despite its declared type.
  const result: Partial<AdobeStateGetReturnValue> | undefined =
    await state.get(key);

  if (result?.value === undefined) {
    return null;
  }

  return { expiration: result.expiration ?? null, value: result.value };
}

/**
 * Lists the keys matching a glob pattern, up to {@link MAX_STATE_KEYS}, sorted.
 * @param state - The state client.
 * @param match - The glob pattern.
 */
export async function listStateKeys(state: AdobeState, match: string) {
  const keys: string[] = [];
  let truncated = false;

  for await (const page of state.list({ match })) {
    for (const key of page.keys) {
      if (keys.length >= MAX_STATE_KEYS) {
        truncated = true;
        break;
      }

      keys.push(key);
    }

    if (truncated) {
      break;
    }
  }

  return { keys: keys.sort(), truncated };
}

/**
 * Reads the stats of the state container, or null when they cannot be read.
 * @param state - The state client.
 */
export async function readStateStats(state: AdobeState) {
  try {
    const { bytesKeys, bytesValues, keys } = await state.stats();
    return { bytesKeys, bytesValues, keys };
  } catch {
    return null;
  }
}

const STATE_ERROR_RESPONSES: Record<string, [number, string]> = {
  ERROR_BAD_ARGUMENT: [HTTP_BAD_REQUEST, "invalid-state-argument"],
  ERROR_BAD_CREDENTIALS: [HTTP_SERVICE_UNAVAILABLE, "state-unavailable"],
  ERROR_BAD_REQUEST: [HTTP_BAD_REQUEST, "invalid-state-argument"],
  ERROR_PAYLOAD_TOO_LARGE: [HTTP_PAYLOAD_TOO_LARGE, "state-payload-too-large"],
  ERROR_REQUEST_RATE_TOO_HIGH: [HTTP_TOO_MANY_REQUESTS, "state-rate-limited"],
  ERROR_UNAUTHORIZED: [HTTP_SERVICE_UNAVAILABLE, "state-unavailable"],
};

/**
 * Maps an `aio-lib-state` failure to an error response, or returns null when unknown.
 * @param error - The error thrown while reaching the state.
 */
export function toAppStateErrorResponse(error: unknown) {
  if (!(error instanceof Error) || error.name !== "AdobeStateLibError") {
    return null;
  }

  const code = (error as { code?: string }).code ?? "";
  const [status, bodyCode] = STATE_ERROR_RESPONSES[code] ?? [
    HTTP_BAD_GATEWAY,
    "state-error",
  ];

  return buildErrorResponse(status, {
    body: { code: bodyCode, message: error.message },
  });
}
