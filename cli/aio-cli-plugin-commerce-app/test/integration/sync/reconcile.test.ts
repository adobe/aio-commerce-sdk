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

import { ProjectFiles } from "#project/files";
import { reconcileProject } from "#sync/reconcile";
import { EMPTY_DESCRIPTION } from "#test/fixtures/lib-app";
import {
  APP_PROJECT,
  expectProjectFiles,
  fixtureFiles,
  readProjectFile,
} from "#test/fixtures/project";

import type {
  ExtensionNeeds,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";
import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import type { WebpackTypeScript } from "#sync/webpack";

const EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const HOOK =
  "aio commerce app hooks pre-app-build --extension commerce/extensibility/1";

const NEW_WEBPACK_CONFIG = await fixtureFiles("sync-typescript/new/expected");

const EXTENSIBILITY: ExtensionNeeds = {
  extConfigPath: EXT_CONFIG,
  extensionPointId: "commerce/extensibility/1",
  hooks: { "pre-app-build": HOOK },
  obsoleteInputs: [
    {
      action: "app-management/installation",
      input: "LOG_LEVEL",
      value: "$LOG_LEVEL",
    },
    { action: "app-management/installation", input: "OLD_INPUT" },
  ],
  packages: {
    "app-management": {
      actions: {
        installation: {
          annotations: { final: true },
          defaults: { runtime: "nodejs:26" },
          function: ".generated/actions/app-management/installation.js",
          inputs: { KEY: "$KEY" },
          limits: { timeout: 600_000 },
          web: "yes",
        },
      },
      inputs: { LOG_LEVEL: "$LOG_LEVEL" },
      license: "Apache-2.0",
    },
  },
  view: [],
  workerProcess: ["app-management/installation"],
};

const BACKEND_UI: ExtensionNeeds = {
  extConfigPath: "src/commerce-backend-ui-2/ext.config.yaml",
  extensionPointId: "commerce/backend-ui/2",
  hooks: {},
  obsoleteInputs: [],
  packages: {},
  view: ["index.html"],
  web: "web-src",
  workerProcess: [],
};

/**
 * Reconciles a project, {@link APP_PROJECT} with `files` over it, with `description`, writes the
 * result and runs `check` on it.
 */
async function reconcile(
  files: Record<string, string>,
  description: Partial<ProjectDescription>,
  check: (
    projectDir: string,
    reconciliation: Awaited<ReturnType<typeof reconcileProject>>,
  ) => Promise<void>,
  options: { packageManager?: PackageManager; scope?: string } = {},
) {
  await withTempFiles({ ...APP_PROJECT, ...files }, async (projectDir) => {
    const projectFiles = new ProjectFiles(projectDir);
    const reconciliation = await reconcileProject(
      projectFiles,
      { ...EMPTY_DESCRIPTION, ...description },
      { packageManager: "npm", ...options },
    );
    await projectFiles.commit();

    await check(projectDir, reconciliation);
  });
}

/** Reconciles as {@link reconcile} does, and returns the error it throws. */
async function reconcileError(
  files: Record<string, string>,
  description: Partial<ProjectDescription>,
) {
  return await withTempFiles(
    { ...APP_PROJECT, ...files },
    async (projectDir) =>
      await reconcileProject(
        new ProjectFiles(projectDir),
        { ...EMPTY_DESCRIPTION, ...description },
        { packageManager: "npm" },
      ).catch((error: unknown) => error),
  );
}

describe("reconcileProject", () => {
  test("overwrites generated files, deletes obsolete ones and creates scaffolds only when missing", async () => {
    await reconcile(
      {
        "generated.js": "export const edited = true;\n",
        "obsolete.json": "{}\n",
        "user.js": "export const mine = true;\n",
      },
      {
        files: {
          generated: { "generated.js": "export {};\n" },
          obsolete: ["obsolete.json"],
          scaffolds: [
            {
              files: { "new.js": "export const a=1\n", "user.js": "// lib\n" },
              package: { devDependencies: { "scaffold-dep": "^1.0.0" } },
            },
            {
              files: { "skipped.js": "// skipped\n" },
              package: { devDependencies: { "skipped-dep": "^1.0.0" } },
              unlessExists: ["user.js"],
            },
          ],
        },
      },
      async (projectDir) => {
        await expectProjectFiles(projectDir, {
          "generated.js": "export {};\n",
          "new.js": "export const a = 1;\n",
          "package.json": [
            "{",
            '  "devDependencies": {',
            '    "scaffold-dep": "^1.0.0"',
            "  }",
            "}",
            "",
          ].join("\n"),
          "user.js": "export const mine = true;\n",
          "obsolete.json": undefined,
          "skipped.js": undefined,
        });
      },
    );
  });

  test("updates an ext.config.yaml and keeps what the user added", async () => {
    await reconcile(
      await fixtureFiles("sync/ext-config/project"),
      {
        extensions: [EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        await expectProjectFiles(
          projectDir,
          await fixtureFiles("sync/ext-config/expected"),
        );
      },
    );
  });

  test("creates a missing ext.config.yaml with its default web folder and view", async () => {
    await reconcile({}, { extensions: [BACKEND_UI] }, async (projectDir) => {
      await expectProjectFiles(projectDir, {
        "src/commerce-backend-ui-2/ext.config.yaml": [
          "web: web-src",
          "",
          "operations:",
          "  view:",
          "    - type: web",
          "      impl: index.html",
          "",
        ].join("\n"),
      });
    });
  });

  test("keeps an existing web folder and view", async () => {
    const files = {
      "src/commerce-backend-ui-2/ext.config.yaml": [
        "web: my-web",
        "operations:",
        "  view:",
        "    - type: web",
        "      impl: main.html",
        "",
      ].join("\n"),
    };

    await reconcile(files, { extensions: [BACKEND_UI] }, async (projectDir) => {
      await expectProjectFiles(projectDir, files);
    });
  });

  test("joins a hook that runs a script through a command", async () => {
    await reconcile(
      {
        "src/commerce-extensibility-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: node scripts/check.js",
          "",
        ].join("\n"),
      },
      { extensions: [EXTENSIBILITY] },
      async (projectDir) => {
        await expect(
          readProjectFile(projectDir, EXT_CONFIG),
        ).resolves.toContain(`pre-app-build: node scripts/check.js && ${HOOK}`);
      },
    );
  });

  test.each<{ case: string; code: string; files: Record<string, string> }>([
    {
      case: "a hook runs a script file",
      code: "hook-conflict",
      files: {
        "src/commerce-extensibility-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: ./hooks/build.js",
          "",
        ].join("\n"),
      },
    },
    {
      case: "app.config.yaml declares a needed extension point inline",
      code: "invalid-extension-point-entry",
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    hooks:",
          "      pre-app-build: echo hi",
          "",
        ].join("\n"),
      },
    },
    {
      case: "app.config.yaml includes another file for a needed extension point",
      code: "invalid-extension-point-entry",
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    $include: config/extensibility.yaml",
          "",
        ].join("\n"),
      },
    },
    {
      case: "app.config.yaml adds settings next to the include of a needed extension point",
      code: "invalid-extension-point-entry",
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/extensibility/1:",
          "    $include: src/commerce-extensibility-1/ext.config.yaml",
          "    hooks:",
          "      pre-app-build: echo hi",
          "",
        ].join("\n"),
      },
    },
    {
      case: "a file it edits is not valid YAML",
      code: "invalid-project-file",
      files: {
        "app.config.yaml": "extensions: [\n",
      },
    },
  ])("fails with $code when $case", async ({ code, files }) => {
    const error = await reconcileError(files, {
      extensions: [EXTENSIBILITY],
    });

    expect(error).toMatchObject({ code });
  });

  test("includes the extension points in app.config.yaml in the required order and lists them in install.yaml", async () => {
    await reconcile(
      {
        "app.config.yaml": [
          "# The app",
          "application:",
          "  actions: actions",
          "extensions:",
          "  # Extensibility",
          "  commerce/extensibility/1:",
          "    $include: src/commerce-extensibility-1/ext.config.yaml",
          "  dx/excshell/1:",
          "    $include: src/dx-excshell-1/ext.config.yaml",
          "    hooks:",
          "      pre-app-build: echo hi && EXTENSION=extensibility/1 npx aio-commerce-lib-app hooks pre-app-build",
          "",
        ].join("\n"),
        "install.yaml": [
          "extensions:",
          "  - extensionPointId: commerce/extensibility/1",
          "",
        ].join("\n"),
        "src/commerce-extensibility-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: aio commerce app hooks pre-app-build --extension commerce/extensibility/1",
          "",
        ].join("\n"),
      },
      {
        extensions: [BACKEND_UI, EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        await expectProjectFiles(projectDir, {
          ...(await fixtureFiles("sync/extension-order/expected")),
          "install.yaml": [
            "extensions:",
            "  - extensionPointId: commerce/extensibility/1",
            "",
            "  - extensionPointId: commerce/backend-ui/2",
            "",
          ].join("\n"),
        });
      },
    );
  });

  test.each<{
    case: string;
    expected: Record<string, string>;
    files: Record<string, string>;
  }>([
    {
      case: "removes obsolete hook commands from an extension point the project no longer needs",
      expected: {
        "src/commerce-configuration-1/ext.config.yaml": [
          "hooks:",
          "  post-app-deploy: echo hi",
          "",
        ].join("\n"),
      },
      files: {
        "app.config.yaml": [
          "extensions:",
          "  commerce/configuration/1:",
          "    $include: src/commerce-configuration-1/ext.config.yaml",
          "",
        ].join("\n"),
        "src/commerce-configuration-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: EXTENSION=extensibility/1 npx aio-commerce-lib-app hooks pre-app-build",
          "  post-app-deploy: echo hi",
          "",
        ].join("\n"),
      },
    },
    {
      case: "removes a hooks map that has no hook left",
      expected: {
        "src/dx-excshell-1/ext.config.yaml": "web: web-src\n",
      },
      files: {
        "app.config.yaml": [
          "extensions:",
          "  dx/excshell/1:",
          "    $include: src/dx-excshell-1/ext.config.yaml",
          "",
        ].join("\n"),
        "src/dx-excshell-1/ext.config.yaml": [
          "hooks:",
          "  pre-app-build: EXTENSION=extensibility/1 npx aio-commerce-lib-app hooks pre-app-build",
          "web: web-src",
          "",
        ].join("\n"),
      },
    },
  ])("$case", async ({ expected, files }) => {
    await reconcile(
      files,
      { obsoleteHookCommands: ["aio-commerce-lib-app hooks"] },
      async (projectDir) => {
        await expectProjectFiles(projectDir, expected);
      },
    );
  });

  test("with a scope, updates only that extension point's ext.config.yaml and the ones it adds to app.config.yaml", async () => {
    const files = {
      "app.config.yaml": [
        "extensions:",
        "  commerce/extensibility/1:",
        "    $include: src/commerce-extensibility-1/ext.config.yaml",
        "",
      ].join("\n"),
      "src/commerce-extensibility-1/ext.config.yaml": [
        "hooks:",
        "  pre-app-build: echo hi",
        "",
      ].join("\n"),
    };

    await reconcile(
      files,
      { extensions: [BACKEND_UI, EXTENSIBILITY] },
      async (projectDir) => {
        await expect(readProjectFile(projectDir, EXT_CONFIG)).resolves.toBe(
          files[EXT_CONFIG],
        );
        await expect(
          readProjectFile(projectDir, BACKEND_UI.extConfigPath),
        ).resolves.toContain("web: web-src");
      },
      { scope: "commerce/backend-ui/2" },
    );
  });

  test("updates package.json and keeps its indentation", async () => {
    await reconcile(
      {
        "package.json": [
          "{",
          '    "dependencies": {',
          '        "declared": "^2.0.0"',
          "    },",
          '    "imports": {',
          '        "#mine": "./mine.js"',
          "    },",
          '    "name": "app",',
          '    "scripts": {',
          '        "typecheck": "tsc -p web"',
          "    }",
          "}",
          "",
        ].join("\n"),
      },
      {
        package: {
          dependencies: { added: "^1.0.0", declared: "^1.0.0" },
          devDependencies: { "dev-added": "^3.0.0" },
          fields: [
            {
              path: ["@parcel/resolver-default", "packageExports"],
              value: true,
            },
          ],
          imports: { "#app.commerce.config": "./generated.js" },
          scripts: [
            {
              command: "tsc --noEmit",
              name: "typecheck:actions",
              partOf: "typecheck",
            },
          ],
        },
      },
      async (projectDir) => {
        await expectProjectFiles(
          projectDir,
          await fixtureFiles("sync/package-json/expected"),
        );
      },
      { packageManager: "pnpm" },
    );
  });

  describe("with TypeScript actions", () => {
    const withoutRule = [
      "// My webpack settings",
      "module.exports = {",
      '  module: { rules: [{ test: /\\.css$/u, use: "css-loader" }] },',
      "};",
      "",
    ].join("\n");

    const withRule = [
      "module.exports = [",
      '  { module: { rules: [{ loader: "esbuild-loader", test: /\\.tsx?$/u }] } },',
      "];",
      "",
    ].join("\n");

    const fromFunction = "module.exports = (env) => ({ mode: env.mode });\n";
    const throwing = 'throw new Error("broken");\n';

    test.each<{
      case: string;
      expected: Record<string, string>;
      files: Record<string, string>;
      webpack: WebpackTypeScript;
    }>([
      {
        case: "creates webpack-config.cjs with the TypeScript rule and declares its loader",
        expected: {
          ...NEW_WEBPACK_CONFIG,
          "package.json": [
            "{",
            '  "devDependencies": {',
            '    "ts-loader": "^9.6.2"',
            "  }",
            "}",
            "",
          ].join("\n"),
        },
        files: {},
        webpack: { path: "webpack-config.cjs", status: "created" },
      },
      {
        case: "finds the TypeScript rule in a webpack config that exports an array",
        expected: { "webpack-config.js": withRule },
        files: { "webpack-config.js": withRule },
        webpack: { path: "webpack-config.js", status: "present" },
      },
      {
        case: "leaves a webpack config without the TypeScript rule as it is",
        expected: {
          "package.json": APP_PROJECT["package.json"],
          "webpack-config.js": withoutRule,
        },
        files: { "webpack-config.js": withoutRule },
        webpack: { path: "webpack-config.js", status: "missing" },
      },
      {
        case: "leaves a webpack config that exports a function as it is",
        expected: { "webpack-config.cjs": fromFunction },
        files: { "webpack-config.cjs": fromFunction },
        webpack: { path: "webpack-config.cjs", status: "missing" },
      },
      {
        case: "leaves a webpack config that throws while it loads as it is",
        expected: { "webpack-config.js": throwing },
        files: { "webpack-config.js": throwing },
        webpack: { path: "webpack-config.js", status: "missing" },
      },
    ])("$case", async ({ expected, files, webpack }) => {
      await reconcile(
        files,
        { typeScriptActions: true },
        async (projectDir, reconciliation) => {
          await expectProjectFiles(projectDir, expected);
          expect(reconciliation.webpack).toEqual(webpack);
        },
      );
    });
  });
});
