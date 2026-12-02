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

import { withTempFiles } from "@aio-commerce-sdk/scripting-utils/filesystem";
import { describe, expect, test } from "vitest";

import { projectChecks } from "#diagnostics/checks";
import { EMPTY_DESCRIPTION } from "#test/fixtures/lib-app";

describe(projectChecks, () => {
  test("fails when a referenced runtime action doesn't work", async () => {
    await withTempFiles(
      {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    $include: src/commerce-extensibility-1/ext.config.yaml",
          "",
        ].join("\n"),
        "src/commerce-extensibility-1/actions/action.js": [
          "export function main(params) {",
          "  return { body: params };",
          "}",
          "",
        ].join("\n"),
        "src/commerce-extensibility-1/ext.config.yaml": [
          "runtimeManifest:",
          "  packages:",
          "    my-pkg:",
          "      actions:",
          "        no-file:",
          "          function: actions/no-file.js",
          "        not-web:",
          "          function: actions/action.js",
          "        works:",
          "          function: actions/action.js",
          "          web: yes",
          "",
        ].join("\n"),
      },
      async (projectDir) => {
        const [references] = await projectChecks(projectDir, {
          description: {
            ...EMPTY_DESCRIPTION,
            actionReferences: [
              {
                action: "my-pkg/missing",
                configPath: "eventing.commerce.0.events.0.runtimeActions.0",
                extensionPointId: "commerce/extensibility/1",
                web: false,
              },
              {
                action: "my-pkg/no-file",
                configPath: "eventing.commerce.0.events.1.runtimeActions.0",
                extensionPointId: "commerce/extensibility/1",
                web: false,
              },
              {
                action: "my-pkg/not-web",
                configPath: "webhooks.0.runtimeAction",
                extensionPointId: "commerce/extensibility/1",
                web: true,
              },
              {
                action: "my-pkg/works",
                configPath: "webhooks.1.runtimeAction",
                extensionPointId: "commerce/extensibility/1",
                web: true,
              },
            ],
          },
          synced: false,
          webpack: { status: "not-needed" },
        });

        expect(references?.status).toBe("fail");
        const problems = references?.message.split("\n").slice(1);
        expect(problems).toEqual([
          expect.stringContaining(
            "eventing.commerce.0.events.0.runtimeActions.0",
          ),
          expect.stringContaining(
            "eventing.commerce.0.events.1.runtimeActions.0",
          ),
          expect.stringContaining("webhooks.0.runtimeAction"),
        ]);
        expect(problems?.[1]).toContain(
          "src/commerce-extensibility-1/actions/no-file.js",
        );
      },
    );
  });
});
