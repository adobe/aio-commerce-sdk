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

import type {
  INSTALLATION_PREVIEW_REFUSALS,
  INSTALLATION_START_REFUSALS,
  Refusal,
} from "#lib/outcomes";
import type { PlanPreview, RunStatus } from "#lib/schema";

/**
 * How a preview of an installation ended: the plan with its validation (`planned`), or a refusal
 * whose `kind` tells why there is no plan.
 */
export type InstallationPreviewOutcome =
  | { kind: "planned"; preview: PlanPreview }
  | Refusal<(typeof INSTALLATION_PREVIEW_REFUSALS)[number]>;

/** How a start of an installation ended: the new run (`started`), or a refusal whose `kind` tells why. */
export type InstallationStartOutcome =
  | { kind: "started"; run: RunStatus }
  | Refusal<(typeof INSTALLATION_START_REFUSALS)[number]>;
