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

import type * as v from "valibot";
import type {
  Refusal,
  UNASSOCIATION_REFUSALS,
  UPDATE_REFUSALS,
} from "#lib/outcomes";
import type {
  AppConfigSchema,
  EXTENSION_STATUSES,
  ExtensionSchema,
  ScopeSyncSchema,
  UnassociationSchema,
} from "./schema";

/** A status an extension can have. */
export type ExtensionStatus = (typeof EXTENSION_STATUSES)[number];

/** An extension: the association of an App Builder app with a Commerce instance. */
export type Extension = v.InferOutput<typeof ExtensionSchema>;

/** The configuration of an app, with its metadata typed. */
export type AppConfig = v.InferOutput<typeof AppConfigSchema>;

/** The scope tree of an app after a refresh from Commerce. */
export type ScopeSync = v.InferOutput<typeof ScopeSyncSchema>;

/** The unassociated extension and the result of the cleanup in the app. */
export type Unassociation = v.InferOutput<typeof UnassociationSchema>;

/** How an update of an extension ended: the `updated` extension, or `stale-config` when the version to change is not the current one. */
export type ExtensionUpdateOutcome =
  | { kind: "updated"; extension: Extension }
  | Refusal<(typeof UPDATE_REFUSALS)[number]>;

/**
 * How the unassociation of an extension ended: `unassociated` with the cleanup result,
 * `already-unassociated`, or a refusal whose `kind` tells why it was not unassociated.
 */
export type ExtensionDeletionOutcome =
  | { kind: "unassociated"; unassociation: Unassociation }
  | { kind: "already-unassociated" }
  | Refusal<(typeof UNASSOCIATION_REFUSALS)[number]>;
