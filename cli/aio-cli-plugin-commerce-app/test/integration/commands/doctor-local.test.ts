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

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { beforeEach, describe, expect, test, vi } from "vitest";

import Doctor from "#commands/doctor";
import Sync from "#commands/sync";
import { installLibAppWithoutProject } from "#test/fixtures/lib-app";
import {
  APP_PROJECT,
  fixtureFiles,
  NPM_LOCK,
  PASSWORD_FIELD_CONFIG,
  PNPM_LOCK,
  withProject,
} from "#test/fixtures/project";
import { runCommand, runJson } from "#test/fixtures/run-command";
import { useFakePackageManager } from "#test/setup/package-manager";

useFakePackageManager();

describe("aio commerce app doctor --local", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
  });

  test("fails the drift check with the files sync would change", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async () => {
      const { exitCode, json } = await runJson(Doctor, ["--local"]);

      expect(exitCode).toBe(1);
      expect(json.checks).toContainEqual(
        expect.objectContaining({
          files: expect.arrayContaining([
            "src/commerce-extensibility-1/ext.config.yaml",
          ]),
          fix: { command: ["aio", "commerce", "app", "sync"] },
          name: "drift",
          status: "failed",
        }),
      );
    });
  });

  test("passes every check after a sync, whatever the JSON formatting of the generated files", async () => {
    await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async (projectDir) => {
      await runCommand(Sync);
      const manifest = join(
        projectDir,
        "src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
      );
      await writeFile(
        manifest,
        JSON.stringify(JSON.parse(await readFile(manifest, "utf8"))),
      );

      const { exitCode, json } = await runJson(Doctor, ["--local"], {
        plugins: { "@adobe/aio-cli-plugin-app": "14.11.0" },
      });

      expect(exitCode).toBe(0);
      expect(json.checks).toMatchObject([
        { name: "migrate", status: "passed" },
        { name: "drift", status: "passed" },
        { name: "action-references", status: "passed" },
        { name: "encryption-key", status: "passed" },
        { name: "webpack", status: "passed" },
        { name: "plugin-app", status: "passed" },
      ]);
    });
  });

  test.each<{ case: string; plugins: Record<string, string> }>([
    {
      case: "is below 14.11.0",
      plugins: { "@adobe/aio-cli-plugin-app": "14.10.0" },
    },
    { case: "is missing", plugins: {} },
  ])(
    "fails the plugin-app check when aio's plugin-app $case",
    async ({ plugins }) => {
      await withProject({ ...APP_PROJECT, ...NPM_LOCK }, async () => {
        await runCommand(Sync);

        const { exitCode, json } = await runJson(Doctor, ["--local"], {
          plugins,
        });

        expect(exitCode).toBe(1);
        expect(json.checks).toContainEqual(
          expect.objectContaining({ name: "plugin-app", status: "failed" }),
        );
      });
    },
  );

  test("fails the action-references check with each referenced runtime action that doesn't work", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "app.commerce.config.ts": [
          'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
          "",
          "const event = {",
          '  description: "A customer logged in",',
          '  fields: [{ name: "id" }],',
          '  label: "Customer login",',
          "};",
          "",
          "const webhook = {",
          '  batch_name: "my_app",',
          '  method: "POST",',
          '  webhook_method: "plugin.method",',
          '  webhook_type: "after",',
          "};",
          "",
          "export default defineConfig({",
          "  eventing: {",
          "    commerce: [",
          "      {",
          "        events: [",
          '          { ...event, name: "observer.one", runtimeActions: ["my-pkg/missing"] },',
          '          { ...event, name: "observer.two", runtimeActions: ["my-pkg/no-file"] },',
          "        ],",
          '        provider: { description: "Events of the app", label: "Provider" },',
          "      },",
          "    ],",
          "  },",
          "  metadata: {",
          '    description: "An app.",',
          '    displayName: "My App",',
          '    id: "my-app",',
          '    version: "1.0.0",',
          "  },",
          "  webhooks: [",
          "    {",
          '      description: "A webhook.",',
          '      label: "Not web",',
          '      runtimeAction: "my-pkg/not-web",',
          '      webhook: { ...webhook, hook_name: "not_web" },',
          "    },",
          "    {",
          '      description: "A webhook.",',
          '      label: "Works",',
          '      runtimeAction: "my-pkg/works",',
          '      webhook: { ...webhook, hook_name: "works" },',
          "    },",
          "  ],",
          "});",
          "",
        ].join("\n"),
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
      async () => {
        const { json } = await runJson(Doctor, ["--local"]);
        const references = json.checks.find(
          ({ name }: { name: string }) => name === "action-references",
        );

        expect(references.status).toBe("failed");

        for (const fact of [
          "eventing.commerce.0.events.0.runtimeActions.0",
          "eventing.commerce.0.events.1.runtimeActions.0",
          "webhooks.0.runtimeAction",
          "src/commerce-extensibility-1/actions/no-file.js",
        ]) {
          expect(references.message).toContain(fact);
        }

        expect(references.message).not.toContain("webhooks.1.runtimeAction");
      },
    );
  });

  test("fails when a config field is a password and the encryption key is missing", async () => {
    await withProject(
      { ...APP_PROJECT, ...PASSWORD_FIELD_CONFIG },
      async () => {
        const { json } = await runJson(Doctor, ["--local"]);

        expect(json.checks).toContainEqual(
          expect.objectContaining({
            fix: { command: ["aio", "commerce", "app", "sync"] },
            name: "encryption-key",
            next: [
              expect.objectContaining({
                command: [
                  "aio",
                  "commerce",
                  "app",
                  "config",
                  "encryption",
                  "setup",
                ],
              }),
            ],
            status: "failed",
          }),
        );
      },
    );
  });

  test("warns when the webpack config has no TypeScript rule that the plugin can find", async () => {
    await withProject(
      {
        ...APP_PROJECT,
        "webpack-config.cjs":
          "module.exports = (env) => ({ mode: env.mode });\n",
      },
      async () => {
        const { json } = await runJson(Doctor, ["--local"]);

        expect(json.checks).toContainEqual(
          expect.objectContaining({
            name: "webpack",
            remediation: expect.stringContaining('loader: "ts-loader"'),
            status: "warning",
          }),
        );
      },
    );
  });

  test("fails the lib-app and migrate checks and skips the checks of the project's files in a project that the lib-app binary set up", async () => {
    await withTempFiles(
      await fixtureFiles("migrate/project"),
      async (projectDir) => {
        await installLibAppWithoutProject(projectDir);
        const { exitCode, json } = await withChdir(projectDir, () =>
          runJson(Doctor, ["--local"], {
            plugins: { "@adobe/aio-cli-plugin-app": "14.11.0" },
          }),
        );

        expect(exitCode).toBe(1);
        expect(json.checks).toMatchObject([
          { name: "lib-app", status: "failed" },
          {
            fix: { command: ["aio", "commerce", "app", "migrate"] },
            name: "migrate",
            status: "failed",
          },
          { name: "drift", status: "skipped" },
          { name: "action-references", status: "skipped" },
          { name: "encryption-key", status: "skipped" },
          { name: "webpack", status: "skipped" },
          { name: "plugin-app", status: "passed" },
        ]);
      },
    );
  });

  test("fails the lib-app check with the project's install command when the project's dependencies are not installed", async () => {
    await withTempFiles(
      {
        ...APP_PROJECT,
        ...PNPM_LOCK,
        "package.json": [
          "{",
          '  "dependencies": {',
          '    "@adobe/aio-commerce-lib-app": "^3.0.0"',
          "  }",
          "}",
          "",
        ].join("\n"),
      },
      async (projectDir) => {
        const { exitCode, json } = await withChdir(projectDir, () =>
          runJson(Doctor, ["--local"], {
            plugins: { "@adobe/aio-cli-plugin-app": "14.11.0" },
          }),
        );

        expect(exitCode).toBe(1);
        expect(json.checks).toMatchObject([
          {
            name: "lib-app",
            next: [{ command: ["pnpm", "i"] }],
            status: "failed",
          },
          { name: "migrate", status: "passed" },
          { name: "drift", status: "skipped" },
          { name: "action-references", status: "skipped" },
          { name: "encryption-key", status: "skipped" },
          { name: "webpack", status: "skipped" },
          { name: "plugin-app", status: "passed" },
        ]);
      },
    );
  });
});
