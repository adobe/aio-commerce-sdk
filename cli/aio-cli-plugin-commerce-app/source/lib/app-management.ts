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

import { getCliEnv } from "@adobe/aio-cli-lib-commerce";

/**
 * The App Management UI of a Commerce instance in Experience Cloud, or one of its pages. The UI
 * names the instance by the base64 of its base URL followed by `/env/saas` or `/env/paas`, and runs
 * on the stage host when aio's environment is stage.
 *
 * @param instance - The instance's base URL and deployment type.
 * @param orgId - The IMS org the UI opens in.
 * @param page - The page under the instance's UI, such as `configure/<extension-id>`.
 */
export function appManagementUrl(
  { baseUrl, type }: { baseUrl: string; type: "saas" | "paas" },
  orgId: string,
  page?: string,
) {
  const host =
    getCliEnv() === "stage"
      ? "experience-stage.adobe.com"
      : "experience.adobe.com";
  const code = Buffer.from(`${baseUrl}/env/${type}`).toString("base64");
  const url = `https://${host}/#/@${encodeURIComponent(orgId)}/commerce/app-management/${code}`;

  return page === undefined ? url : `${url}/${page}`;
}
