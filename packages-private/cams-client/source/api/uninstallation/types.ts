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

import type { Extension } from "#api/extensions/types";
import type {
  Refusal,
  UNINSTALLATION_PREVIEW_REFUSALS,
  UNINSTALLATION_START_REFUSALS,
} from "#lib/outcomes";
import type { PlanPreview, RunStatus } from "#lib/schema";

/**
 * How a preview of an uninstallation ended: the plan with its validation (`planned`), `no-plan` when
 * the uninstallation needs none, or a refusal whose `kind` tells why there is no plan.
 *
 * An uninstallation needs no plan when the app is not installed, has only business configuration,
 * or predates lifecycle plans.
 */
export type UninstallationPreviewOutcome =
  | { kind: "planned"; preview: PlanPreview }
  | { kind: "no-plan" }
  | Refusal<(typeof UNINSTALLATION_PREVIEW_REFUSALS)[number]>;

/**
 * How a start of an uninstallation ended: the new run (`started`), the extension when a start
 * without a plan had nothing to run (`uninstalled`), or a refusal whose `kind` tells why.
 *
 * A start without a plan has nothing to run for an app with only business configuration, or for an
 * app on an older SDK that uninstalls at once.
 */
export type UninstallationStartOutcome =
  | { kind: "started"; run: RunStatus }
  | { kind: "uninstalled"; extension: Extension }
  | Refusal<(typeof UNINSTALLATION_START_REFUSALS)[number]>;
