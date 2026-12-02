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

import { realpathSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Sync from "#commands/commerce/app/sync";
import { runPackageManagerProcess } from "#project/package-manager-process";
import { readProjectFile, withProject } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type {
  ExtensionNeeds,
  ProjectDescription,
} from "@adobe/aio-commerce-lib-app/project";

// Running the package manager spawns a process, which the tests replace.
vi.mock("#project/package-manager-process", () => ({
  runPackageManagerProcess: vi.fn(() => true),
}));

const VALID_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY_FILE = /^AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=[\da-f]{64}\n$/u;
const EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const HOOK =
  "aio commerce app hooks pre-app-build --extension commerce/extensibility/1";
const OLD_HOOK =
  "EXTENSION=extensibility/1 npx aio-commerce-lib-app hooks pre-app-build";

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

async function sync(argv: string[] = []) {
  return await runCommand(Sync, argv);
}

/** Syncs a project with `files` against a description. */
function syncProject(
  files: Record<string, string>,
  description: Partial<ProjectDescription>,
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof sync>>,
  ) => Promise<void> | void,
  argv: string[] = [],
) {
  return withProject(files, { description }, async (projectDir) => {
    await check(projectDir, await sync(argv));
  });
}

describe("aio commerce app sync", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
    vi.mocked(runPackageManagerProcess).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("loading the project's lib-app", () => {
    test("exits with 1 when the project has no lib-app", async () => {
      await withTempFiles(
        { "app.commerce.config.ts": "" },
        async (projectDir) => {
          const { exitCode, stderr } = await withChdir(projectDir, () =>
            sync(),
          );

          expect(exitCode).toBe(1);
          expect(stderr).toContain(
            "The project has no @adobe/aio-commerce-lib-app installed.",
          );
        },
      );
    });

    test.each([
      {
        case: "fails when it has no ./project entry point",
        exitCode: 1,
        options: { project: false, version: "2.2.0" },
        stderr: [
          "The project's @adobe/aio-commerce-lib-app 2.2.0 is too old for this command.",
          "Update @adobe/aio-commerce-lib-app to 2.3.0 or later",
        ],
      },
      {
        case: "fails when it is of a newer major",
        exitCode: 1,
        options: { version: "3.0.0" },
        stderr: [
          "The project's @adobe/aio-commerce-lib-app 3.0.0 is newer than this plugin supports.",
          "Update the plugin with `aio plugins update`.",
        ],
      },
      {
        case: "reads a snapshot release",
        exitCode: 0,
        options: { version: "2.3.0-beta-20261201120000" },
        stderr: [],
      },
      {
        case: "reads an earlier version that has ./project",
        exitCode: 0,
        options: { version: "2.2.0" },
        stderr: [],
      },
    ])("$case", async ({ exitCode, options, stderr }) => {
      await withProject({}, options, async () => {
        const result = await sync();

        expect(result.exitCode).toBe(exitCode);
        for (const line of stderr) {
          expect(result.stderr).toContain(line);
        }
      });
    });

    test("exits with 1 and shows the issues when the app config is invalid", async () => {
      await withProject(
        {},
        { invalidConfig: "Invalid commerce app config" },
        async () => {
          const { exitCode, stderr } = await sync();

          expect(exitCode).toBe(1);
          expect(stderr).toContain("Invalid commerce app config");
          expect(stderr).toContain("metadata.id: Invalid id");
        },
      );
    });
  });

  test("overwrites generated files, deletes obsolete ones and creates scaffolds only when missing", async () => {
    await syncProject(
      {
        "generated.js": "// edited\n",
        "obsolete.json": "{}\n",
        "user.js": "// mine\n",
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
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        expect(await readProjectFile(projectDir, "generated.js")).toBe(
          "export {};\n",
        );
        expect(
          await readProjectFile(projectDir, "obsolete.json"),
        ).toBeUndefined();
        expect(await readProjectFile(projectDir, "user.js")).toBe("// mine\n");
        expect(await readProjectFile(projectDir, "new.js")).toBe(
          "export const a = 1;\n",
        );
        expect(await readProjectFile(projectDir, "skipped.js")).toBeUndefined();
        expect(
          JSON.parse((await readProjectFile(projectDir, "package.json")) ?? ""),
        ).toEqual({ devDependencies: { "scaffold-dep": "^1.0.0" } });
      },
    );
  });

  test("updates an ext.config.yaml and keeps what the user added", async () => {
    await syncProject(
      {
        [EXT_CONFIG]: [
          "# My extension",
          "hooks:",
          `  pre-app-build: ${OLD_HOOK}`,
          "  post-app-deploy: echo deployed",
          "operations:",
          "  workerProcess:",
          "    - type: action",
          "      impl: app-management/removed",
          "runtimeManifest:",
          "  packages:",
          "    app-management:",
          "      license: Apache-2.0",
          "      actions:",
          "        installation:",
          "          function: old.js",
          "          runtime: nodejs:22",
          "          inputs:",
          "            LOG_LEVEL: $LOG_LEVEL",
          "            OLD_INPUT: x",
          "            MINE: mine",
          "        removed:",
          "          function: removed.js",
          "    my-package:",
          "      actions:",
          "        mine:",
          "          function: actions/mine.js",
          "          inputs:",
          "            LOG_LEVEL: debug",
          "",
        ].join("\n"),
      },
      {
        extensions: [EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        expect(await readProjectFile(projectDir, EXT_CONFIG)).toBe(
          [
            "# My extension",
            "hooks:",
            `  pre-app-build: ${HOOK}`,
            "  post-app-deploy: echo deployed",
            "operations:",
            "  workerProcess:",
            "    - type: action",
            "      impl: app-management/installation",
            "runtimeManifest:",
            "  packages:",
            "    app-management:",
            "      license: Apache-2.0",
            "      actions:",
            "        installation:",
            "          function: .generated/actions/app-management/installation.js",
            "          web: yes",
            "          runtime: nodejs:22",
            "          inputs:",
            "            MINE: mine",
            "            KEY: $KEY",
            "          annotations:",
            "            final: true",
            "          limits:",
            "            timeout: 600000",
            "      inputs:",
            "        LOG_LEVEL: $LOG_LEVEL",
            "    my-package:",
            "      actions:",
            "        mine:",
            "          function: actions/mine.js",
            "          inputs:",
            "            LOG_LEVEL: debug",
            "",
          ].join("\n"),
        );
      },
    );
  });

  test("creates a missing ext.config.yaml with its default web folder and view", async () => {
    await syncProject({}, { extensions: [BACKEND_UI] }, async (projectDir) => {
      expect(await readProjectFile(projectDir, BACKEND_UI.extConfigPath)).toBe(
        [
          "web: web-src",
          "",
          "operations:",
          "  view:",
          "    - type: web",
          "      impl: index.html",
          "",
        ].join("\n"),
      );
    });
  });

  test("keeps an existing web folder and view", async () => {
    const extConfig = [
      "web: my-web",
      "operations:",
      "  view:",
      "    - type: web",
      "      impl: main.html",
      "",
    ].join("\n");

    await syncProject(
      { [BACKEND_UI.extConfigPath]: extConfig },
      { extensions: [BACKEND_UI] },
      async (projectDir) => {
        expect(
          await readProjectFile(projectDir, BACKEND_UI.extConfigPath),
        ).toBe(extConfig);
      },
    );
  });

  test("exits with 1 when a hook runs a script file", async () => {
    await syncProject(
      { [EXT_CONFIG]: "hooks:\n  pre-app-build: ./hooks/build.js\n" },
      { extensions: [EXTENSIBILITY] },
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          `The pre-app-build hook in ${EXT_CONFIG} runs a script file.`,
        );
      },
    );
  });

  test("joins a hook that runs a script through a command", async () => {
    await syncProject(
      { [EXT_CONFIG]: "hooks:\n  pre-app-build: node scripts/check.js\n" },
      { extensions: [EXTENSIBILITY] },
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        expect(await readProjectFile(projectDir, EXT_CONFIG)).toContain(
          `pre-app-build: node scripts/check.js && ${HOOK}`,
        );
      },
    );
  });

  test.each([
    {
      case: "declares it inline",
      entry: "    hooks:\n      pre-app-build: echo hi\n",
    },
    {
      case: "includes another file",
      entry: "    $include: config/extensibility.yaml\n",
    },
    {
      case: "adds settings next to the include",
      entry: `    $include: ${EXT_CONFIG}\n    hooks:\n      pre-app-build: echo hi\n`,
    },
  ])(
    "exits with 1 and changes nothing when app.config.yaml $case for a needed extension point",
    async ({ entry }) => {
      const appConfig = `extensions:\n  commerce/extensibility/1:\n${entry}`;

      await syncProject(
        { "app.config.yaml": appConfig },
        { extensions: [EXTENSIBILITY] },
        async (projectDir, { exitCode, stderr }) => {
          expect(exitCode).toBe(1);
          expect(stderr).toContain(
            `app.config.yaml must include ${EXT_CONFIG} for commerce/extensibility/1, and nothing else.`,
          );
          expect(await readProjectFile(projectDir, "app.config.yaml")).toBe(
            appConfig,
          );
        },
      );
    },
  );

  test("includes the extension points in app.config.yaml in the required order and lists them in install.yaml", async () => {
    await syncProject(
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
          `      pre-app-build: echo hi && ${OLD_HOOK}`,
          "",
        ].join("\n"),
        "install.yaml":
          "extensions:\n  - extensionPointId: commerce/extensibility/1\n",
        "src/commerce-extensibility-1/ext.config.yaml": `hooks:\n  pre-app-build: ${HOOK}\n`,
      },
      {
        extensions: [BACKEND_UI, EXTENSIBILITY],
        obsoleteHookCommands: ["aio-commerce-lib-app hooks"],
      },
      async (projectDir) => {
        expect(await readProjectFile(projectDir, "app.config.yaml")).toBe(
          [
            "# The app",
            "application:",
            "  actions: actions",
            "extensions:",
            "  commerce/backend-ui/2:",
            "    $include: src/commerce-backend-ui-2/ext.config.yaml",
            "  # Extensibility",
            "  commerce/extensibility/1:",
            "    $include: src/commerce-extensibility-1/ext.config.yaml",
            "  dx/excshell/1:",
            "    $include: src/dx-excshell-1/ext.config.yaml",
            "    hooks:",
            "      pre-app-build: echo hi",
            "",
          ].join("\n"),
        );
        expect(await readProjectFile(projectDir, "install.yaml")).toBe(
          [
            "extensions:",
            "  - extensionPointId: commerce/extensibility/1",
            "",
            "  - extensionPointId: commerce/backend-ui/2",
            "",
          ].join("\n"),
        );
      },
    );
  });

  test("removes obsolete hook commands from an extension point the project no longer needs", async () => {
    const configuration = "src/commerce-configuration-1/ext.config.yaml";
    await syncProject(
      {
        "app.config.yaml": `extensions:\n  commerce/configuration/1:\n    $include: ${configuration}\n`,
        [configuration]: `hooks:\n  pre-app-build: ${OLD_HOOK}\n  post-app-deploy: echo hi\n`,
      },
      { obsoleteHookCommands: ["aio-commerce-lib-app hooks"] },
      async (projectDir) => {
        expect(await readProjectFile(projectDir, configuration)).toBe(
          "hooks:\n  post-app-deploy: echo hi\n",
        );
      },
    );
  });

  test("removes a hooks map that has no hook left", async () => {
    const excshell = "src/dx-excshell-1/ext.config.yaml";
    await syncProject(
      {
        "app.config.yaml": `extensions:\n  dx/excshell/1:\n    $include: ${excshell}\n`,
        [excshell]: `hooks:\n  pre-app-build: ${OLD_HOOK}\nweb: web-src\n`,
      },
      { obsoleteHookCommands: ["aio-commerce-lib-app hooks"] },
      async (projectDir) => {
        expect(await readProjectFile(projectDir, excshell)).toBe(
          "web: web-src\n",
        );
      },
    );
  });

  test("with --extension, updates only that extension point's ext.config.yaml and the ones it adds to app.config.yaml", async () => {
    const extConfig = "hooks:\n  pre-app-build: echo hi\n";
    await syncProject(
      {
        "app.config.yaml": `extensions:\n  commerce/extensibility/1:\n    $include: ${EXT_CONFIG}\n`,
        [EXT_CONFIG]: extConfig,
      },
      { extensions: [BACKEND_UI, EXTENSIBILITY] },
      async (projectDir) => {
        expect(await readProjectFile(projectDir, EXT_CONFIG)).toBe(extConfig);
        expect(
          await readProjectFile(projectDir, BACKEND_UI.extConfigPath),
        ).toContain("web: web-src");
      },
      ["--extension", "commerce/backend-ui/2"],
    );
  });

  test("updates package.json and keeps its indentation", async () => {
    await syncProject(
      {
        "package.json": `${JSON.stringify(
          {
            dependencies: { declared: "^2.0.0" },
            imports: { "#mine": "./mine.js" },
            name: "app",
            scripts: { typecheck: "tsc -p web" },
          },
          null,
          4,
        )}\n`,
        "pnpm-lock.yaml": "",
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
        expect(await readProjectFile(projectDir, "package.json")).toBe(
          `${JSON.stringify(
            {
              dependencies: { added: "^1.0.0", declared: "^2.0.0" },
              imports: {
                "#mine": "./mine.js",
                "#app.commerce.config": "./generated.js",
              },
              name: "app",
              scripts: {
                typecheck: "tsc -p web && pnpm run typecheck:actions",
                "typecheck:actions": "tsc --noEmit",
              },
              devDependencies: { "dev-added": "^3.0.0" },
              "@parcel/resolver-default": { packageExports: true },
            },
            null,
            4,
          )}\n`,
        );
      },
    );
  });

  test("changes nothing when run again", async () => {
    const description: Partial<ProjectDescription> = {
      extensions: [BACKEND_UI, EXTENSIBILITY],
      files: {
        generated: { "generated.js": "export {};\n" },
        obsolete: [],
        scaffolds: [],
      },
      package: { imports: { "#a": "./a.js" } },
    };

    await withProject({}, { description }, async (projectDir) => {
      await sync();
      const paths = [
        "app.config.yaml",
        "install.yaml",
        "package.json",
        EXT_CONFIG,
        BACKEND_UI.extConfigPath,
      ];
      const before = await Promise.all(
        paths.map((path) => readProjectFile(projectDir, path)),
      );

      const { stdout } = await sync();

      expect(stdout).toContain(
        "The project's files already match app.commerce.config.",
      );
      expect(
        await Promise.all(
          paths.map((path) => readProjectFile(projectDir, path)),
        ),
      ).toEqual(before);
    });
  });

  test("installs with the project's package manager only when a needed package is missing", async () => {
    const description = {
      package: { dependencies: { present: "^1.0.0", missing: "^1.0.0" } },
    };
    await withProject(
      {
        "pnpm-lock.yaml": "",
        "node_modules/present/package.json": '{"version":"1.2.0"}',
      },
      { description },
      async (projectDir) => {
        await sync();
        expect(vi.mocked(runPackageManagerProcess).mock.calls).toEqual([
          ["pnpm", ["i"], realpathSync(projectDir)],
        ]);

        await mkdir(join(projectDir, "node_modules", "missing"));
        await writeFile(
          join(projectDir, "node_modules", "missing", "package.json"),
          '{"version":"1.0.1"}',
        );
        vi.mocked(runPackageManagerProcess).mockClear();
        await sync();

        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });

  test("exits with 1 when the install fails", async () => {
    vi.mocked(runPackageManagerProcess).mockReturnValueOnce(false);

    await syncProject(
      { "package-lock.json": "{}" },
      { package: { dependencies: { missing: "^1.0.0" } } },
      (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain("`npm i` failed.");
        expect(stderr).toContain(
          `Run \`npm i\` in ${realpathSync(projectDir)} to see why.`,
        );
      },
    );
  });

  test("bundles a TypeScript app config into an ES module", async () => {
    await syncProject(
      {
        "app.commerce.config.ts":
          'import { helper } from "some-package";\nconst id: string = "my-app";\nexport default { id, helper };\n',
      },
      {
        after: {
          bundleAppConfig: {
            entry: "app.commerce.config.ts",
            outfile: "out/app.commerce.config.js",
          },
          encryptionKey: false,
        },
      },
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        const bundle = await readProjectFile(
          projectDir,
          "out/app.commerce.config.js",
        );
        expect(bundle).toContain('import { helper } from "some-package";');
        expect(bundle).toContain('var id = "my-app";');
        expect(bundle).toContain("export {");
      },
    );
  });

  test("creates the encryption key when a config field is a password and the key is missing", async () => {
    await syncProject(
      {},
      { after: { encryptionKey: true } },
      async (projectDir) => {
        expect(await readProjectFile(projectDir, ".env")).toMatch(NEW_KEY_FILE);
      },
    );
  });

  test.each([
    { env: VALID_KEY, exitCode: 0 },
    { env: "not-a-key", exitCode: 1 },
  ])("checks an existing encryption key ($env)", async ({ env, exitCode }) => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", env);

    await syncProject(
      {},
      { after: { encryptionKey: true } },
      async (projectDir, result) => {
        expect(result.exitCode).toBe(exitCode);
        expect(await readProjectFile(projectDir, ".env")).toBeUndefined();
      },
    );
  });

  test("exits with 1 when a file it edits is not valid YAML", async () => {
    await syncProject(
      { "app.config.yaml": "extensions: [\n" },
      { extensions: [EXTENSIBILITY] },
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain("app.config.yaml can't be read");
      },
    );
  });
});
