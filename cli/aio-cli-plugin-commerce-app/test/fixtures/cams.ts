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

import {
  SAMPLE_EXTENSION,
  SAMPLE_RUN,
} from "@aio-commerce-sdk/cams-client/testing";

import type { ExtensionStatus, RunStatus } from "@aio-commerce-sdk/cams-client";

export const INSTANCE_URL = "https://commerce.example.com";
export const ORG_ID = "org-1@AdobeOrg";
export const TOKEN = "user-token";

/** The `--json` target of a lifecycle command when the workspace is associated with `INSTANCE_URL`. */
export const ASSOCIATED_TARGET = {
  instance: { baseUrl: INSTANCE_URL, type: "paas" },
  org: ORG_ID,
  source: "association",
  workspace: { id: "ws-1", name: "Stage" },
};

/** A run as the app reports it through CAMS, without child steps. */
export function run(
  id: string,
  status: "failed" | "in-progress" | "pending" | "succeeded",
  details: Partial<RunStatus> = {},
): RunStatus {
  return {
    ...SAMPLE_RUN,
    id,
    status,
    step: { ...SAMPLE_RUN.step, children: [], status },
    ...details,
  };
}

/** An extension on `INSTANCE_URL` with its status history, oldest entry first. */
export function extension(
  currentStatus: ExtensionStatus,
  history: { attemptId?: string; seq: number; status: ExtensionStatus }[] = [],
) {
  return {
    ...SAMPLE_EXTENSION,
    configuration: {
      ...SAMPLE_EXTENSION.configuration,
      status: history.map(({ attemptId = null, seq, status }) => ({
        ...SAMPLE_EXTENSION.configuration.status[0],
        attemptId,
        seq,
        status,
      })),
    },
    currentStatus,
    expiresAt: currentStatus === "UNASSOCIATED" ? "2026-02-01T00:00:00Z" : null,
  };
}
