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
import type { ASSOCIATION_REFUSALS, Refusal } from "#lib/outcomes";
import type { AssociationPreviewSchema, AssociationSchema } from "./schema";

/** What associating a workspace with a Commerce instance would produce. */
export type AssociationPreview = v.InferOutput<typeof AssociationPreviewSchema>;

/** The created extension and how the refresh of its scope tree ended. */
export type Association = v.InferOutput<typeof AssociationSchema>;

/**
 * How an association ended: the created extension (`associated`), or a refusal whose `kind` tells
 * why. `duplicate-association` carries `divergent`, whether the association with this instance
 * differs from the request, and its `existingId` when CAMS knows it. `workspace-already-associated`
 * carries the `existingId` and the `commerceId` of the association with another instance.
 */
export type AssociationOutcome =
  | { kind: "associated"; association: Association }
  | Refusal<(typeof ASSOCIATION_REFUSALS)[number]>;
