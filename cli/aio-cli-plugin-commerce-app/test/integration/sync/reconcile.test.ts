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
  filesOf,
  fixtureFiles,
  readProjectFile,
  readProjectFiles,
} from "#test/fixtures/project";

import type {
  ExtensionNeeds,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";
import type { ProjectPackageManager } from "#project/package-manager";

const EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const HOOK =
  "aio commerce app hooks pre-app-build --extension commerce/extensibility/1";
const NPM: ProjectPackageManager = { agent: "npm", name: "npm" };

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
 * Reconciles a project, the `projects/app` fixture with the fixture folders over it, with
 * `description`, writes the result and runs `check` on it.
 */
async function reconcile(
  folders: string[],
  description: Partial<ProjectDescription>,
  check: (projectDir: string) => Promise<void>,
  options: { packageManager?: ProjectPackageManager; scope?: string } = {},
) {
  await withTempFiles(
    await fixtureFiles("projects/app", ...folders),
    async (projectDir) => {
      const files = new ProjectFiles(projectDir);
      await reconcileProject(
        files,
        { ...EMPTY_DESCRIPTION, ...description },
        { packageManager: NPM, ...options },
      );
      await files.commit();

      await check(projectDir);
    },
  );
}

/** Reconciles as {@link reconcile} does, and returns the error it throws. */
async function reconcileError(
  folders: string[],
  description: Partial<ProjectDescription>,
) {
  return await withTempFiles(
    await fixtureFiles("projects/app", ...folders),
    async (projectDir) =>
      await reconcileProject(
        new ProjectFiles(projectDir),
        { ...EMPTY_DESCRIPTION, ...description },
        { packageManager: NPM },
      ).catch((error: unknown) => error),
  );
}

describe("reconcileProject", () => {
  test("overwrites generated files, deletes obsolete ones and creates scaffolds only when missing", async () => {
    await reconcile(
      ["sync/files/project"],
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
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/files/expected",
        );
        expect(actual).toEqual(expected);
        await expect(
          readProjectFiles(projectDir, ["obsolete.json", "skipped.js"]),
        ).resolves.toEqual({
          "obsolete.json": undefined,
          "skipped.js": undefined,
        });
      },
    );
  });

  test("updates an ext.config.yaml and keeps what the user added", async () => {
    await reconcile(
      ["sync/ext-config/project"],
      {
        extensions: [EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/ext-config/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("creates a missing ext.config.yaml with its default web folder and view", async () => {
    await reconcile([], { extensions: [BACKEND_UI] }, async (projectDir) => {
      const { actual, expected } = await filesOf(
        projectDir,
        "sync/new-web/expected",
      );
      expect(actual).toEqual(expected);
    });
  });

  test("keeps an existing web folder and view", async () => {
    await reconcile(
      ["sync/existing-web/project"],
      { extensions: [BACKEND_UI] },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/existing-web/project",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("joins a hook that runs a script through a command", async () => {
    await reconcile(
      ["sync/command-hook/project"],
      { extensions: [EXTENSIBILITY] },
      async (projectDir) => {
        await expect(
          readProjectFile(projectDir, EXT_CONFIG),
        ).resolves.toContain(`pre-app-build: node scripts/check.js && ${HOOK}`);
      },
    );
  });

  test.each([
    {
      case: "a hook runs a script file",
      folder: "sync/script-hook/project",
      message: `The pre-app-build hook in ${EXT_CONFIG} runs a script file.`,
    },
    {
      case: "app.config.yaml declares a needed extension point inline",
      folder: "sync/app-config-inline/project",
      message: `app.config.yaml must include ${EXT_CONFIG} for commerce/extensibility/1, and nothing else.`,
    },
    {
      case: "app.config.yaml includes another file for a needed extension point",
      folder: "sync/app-config-other-include/project",
      message: `app.config.yaml must include ${EXT_CONFIG} for commerce/extensibility/1, and nothing else.`,
    },
    {
      case: "app.config.yaml adds settings next to the include of a needed extension point",
      folder: "sync/app-config-include-and-settings/project",
      message: `app.config.yaml must include ${EXT_CONFIG} for commerce/extensibility/1, and nothing else.`,
    },
    {
      case: "a file it edits is not valid YAML",
      folder: "sync/invalid-yaml/project",
      message: "app.config.yaml can't be read",
    },
  ])("fails when $case", async ({ folder, message }) => {
    const error = await reconcileError([folder], {
      extensions: [EXTENSIBILITY],
    });

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain(message);
  });

  test("includes the extension points in app.config.yaml in the required order and lists them in install.yaml", async () => {
    await reconcile(
      ["sync/extension-order/project"],
      {
        extensions: [BACKEND_UI, EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/extension-order/expected",
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test.each([
    {
      case: "removes obsolete hook commands from an extension point the project no longer needs",
      folder: "sync/obsolete-hooks",
    },
    {
      case: "removes a hooks map that has no hook left",
      folder: "sync/empty-hooks",
    },
  ])("$case", async ({ folder }) => {
    await reconcile(
      [`${folder}/project`],
      { obsoleteHookCommands: ["aio-commerce-lib-app hooks"] },
      async (projectDir) => {
        const { actual, expected } = await filesOf(
          projectDir,
          `${folder}/expected`,
        );
        expect(actual).toEqual(expected);
      },
    );
  });

  test("with a scope, updates only that extension point's ext.config.yaml and the ones it adds to app.config.yaml", async () => {
    await reconcile(
      ["sync/scoped/project"],
      { extensions: [BACKEND_UI, EXTENSIBILITY] },
      async (projectDir) => {
        await expect(readProjectFile(projectDir, EXT_CONFIG)).resolves.toBe(
          (await fixtureFiles("sync/scoped/project"))[EXT_CONFIG],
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
      ["sync/package-json/project"],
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
        const { actual, expected } = await filesOf(
          projectDir,
          "sync/package-json/expected",
        );
        expect(actual).toEqual(expected);
      },
      { packageManager: { agent: "pnpm", name: "pnpm" } },
    );
  });

  describe("with TypeScript actions", () => {
    test.each([
      {
        case: "creates webpack-config.cjs with the TypeScript rule and declares its loader",
        expected: ["sync-typescript/new/expected"],
        project: [],
      },
      {
        case: "adds the rule to a webpack-config.js that exports an object literal",
        expected: ["sync-typescript/object-literal/expected"],
        project: ["sync-typescript/object-literal/project"],
      },
      {
        case: "leaves a webpack config with a TypeScript rule as it is",
        expected: ["projects/app", "sync-typescript/has-rule/project"],
        project: ["sync-typescript/has-rule/project"],
      },
      {
        case: "leaves a webpack config that doesn't export an object literal as it is",
        expected: ["sync-typescript/function/project"],
        project: ["sync-typescript/function/project"],
      },
    ])("$case", async ({ expected: folders, project }) => {
      await reconcile(
        project,
        { typeScriptActions: true },
        async (projectDir) => {
          const { actual, expected } = await filesOf(projectDir, ...folders);
          expect(actual).toEqual(expected);
        },
      );
    });
  });
});
