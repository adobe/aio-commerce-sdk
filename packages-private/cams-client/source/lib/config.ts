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

/** The CAMS host for the stage environment. */
export const STAGE_CAMS_URL =
  "https://app-management-stage.api.commerce.adobe.com";

/** The CAMS host for the production environment. */
export const PROD_CAMS_URL = "https://app-management.api.commerce.adobe.com";

/**
 * The time in milliseconds a CAMS request may take before it fails with a timeout.
 *
 * CAMS calls the app on Adobe I/O Runtime for some requests, for example to plan an upgrade, and a
 * cold start after a deploy can take longer than ky's 10 second default.
 */
export const CAMS_REQUEST_TIMEOUT_MS = 60_000;
