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

import { describe, expect, test } from "vitest";

import ConfigSchema from "#commands/app/config/schema/index";
import { runJson } from "#test/fixtures/run-command";
import {
  SCHEMA,
  serveConfig,
  setupBusinessConfigTest,
} from "#test/setup/business-config";
import { camsRequests } from "#test/setup/cams";

setupBusinessConfigTest();

describe("aio commerce app config schema", () => {
  test("reads the deployed schema at the global scope", async () => {
    const requests = serveConfig();

    const { exitCode, json } = await runJson(ConfigSchema);

    expect(exitCode).toBe(0);
    expect(json.fields).toEqual(SCHEMA);
    expect(new URL(requests[0]?.url ?? "").searchParams.get("scopeId")).toBe(
      "global-id",
    );
  });

  test("--local reads app.commerce.config without a request", async () => {
    const { exitCode, json } = await runJson(ConfigSchema, ["--local"]);

    expect(exitCode).toBe(0);
    expect(json.fields).toEqual([
      expect.objectContaining({ name: "api_url", type: "url" }),
      expect.objectContaining({ name: "api_key", type: "password" }),
      {
        env: ["saas"],
        label: "Carrier",
        name: "carrier",
        options: null,
        selectionMode: "single",
        type: "dynamicList",
      },
    ]);
    expect(camsRequests).toEqual([]);
  });
});
