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

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { getExecCommand } from "@aio-commerce-sdk/scripting-utils/project";
import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { describe, expect, test, vi } from "vitest";
import { parse } from "yaml";

import { COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS } from "#config/index";
import {
  APP_CONFIG_FILE,
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  COMMERCE_APP_CONFIG_FILE,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  INSTALL_YAML_FILE,
  PACKAGE_JSON_FILE,
} from "#deprecated/commands/constants";
import * as manifestCommand from "#deprecated/commands/generate/manifest/main";
import {
  ensureAppConfig,
  ensureCommerceAppConfig,
  ensureInstallYaml,
  ensurePackageJson,
  runGeneration,
  writePostinstallHook,
} from "#deprecated/commands/init/lib";
import { makeTemplateFiles } from "#test/fixtures/commands";
import {
  configWithAdminUiAclOnly,
  configWithAdminUiMenu,
  configWithAdminUiSingleGrid,
  configWithBusinessConfig,
  configWithCommerceEventing,
  configWithCustomInstallationSteps,
  configWithExternalEventing,
  configWithWebhooks,
  minimalValidConfig,
} from "#test/fixtures/config";
import {
  businessConfigActionFile,
  EMPTY_PROJECT,
  extensibilityActionFile,
  generatedManifestFile,
  generatedSchemaFile,
  INVALID_PROJECT,
  makeAppConfigFile,
  makeProjectFiles,
  ORDERED_EXTENSION_POINTS,
  withGeneratedProject,
  withTempProject,
} from "#test/fixtures/project";

import type { InitFlags } from "#deprecated/commands/init/main";

async function readAppConfigIds(tempDir: string) {
  const content = await readFile(join(tempDir, APP_CONFIG_FILE), "utf-8");
  return Object.keys(parse(content).extensions);
}

describe("commands/init/lib", () => {
  describe("ensureCommerceAppConfig", () => {
    test("returns existing valid CJS config without creating a new one", async () => {
      await withTempFiles(
        makeProjectFiles(minimalValidConfig, "cjs"),
        async (tempDir) => {
          const result = await ensureCommerceAppConfig(tempDir);
          expect(result.config).toEqual(minimalValidConfig);
          expect(result.configFormat).toBe("js");
        },
      );
    });

    test("returns existing valid ESM TypeScript config without creating a new one", async () => {
      await withTempFiles(
        makeProjectFiles(minimalValidConfig, "esm"),
        async (tempDir) => {
          const result = await ensureCommerceAppConfig(tempDir);
          expect(result.config).toEqual(minimalValidConfig);
          expect(result.configFormat).toBe("ts");
        },
      );
    });

    test("creates a JS config file when none exists and options are provided", async () => {
      const options: InitFlags = {
        appName: "Test App",
        configFormat: "js",
        domains: ["businessConfig.schema"],
      };

      await withTempFiles(EMPTY_PROJECT, async (tempDir) => {
        const result = await ensureCommerceAppConfig(tempDir, false, options);

        expect(result.config.metadata.id).toBe("test-app");
        expect(result.config.metadata.displayName).toBe("Test App");
        expect(result.config.businessConfig).toBeDefined();
        expect(result.domains).toContain("businessConfig.schema");

        const content = await readFile(
          join(tempDir, "app.commerce.config.js"),
          "utf-8",
        );
        expect(content).toContain("test-app");
        expect(content).toContain("businessConfig");
      });
    });

    test("creates a TypeScript config when ts format is specified", async () => {
      const options: InitFlags = {
        appName: "TS App",
        configFormat: "ts",
        domains: [],
      };

      await withTempFiles(EMPTY_PROJECT, async (tempDir) => {
        const result = await ensureCommerceAppConfig(tempDir, false, options);

        expect(result.config.metadata.id).toBe("ts-app");
        expect(result.config.metadata.displayName).toBe("TS App");
        expect(result.configFormat).toBe("ts");

        const content = await readFile(
          join(tempDir, "app.commerce.config.ts"),
          "utf-8",
        );
        expect(content).toContain("export default");
      });
    });

    test("includes selected domain defaults in generated config", async () => {
      const options: InitFlags = {
        appName: "Full App",
        configFormat: "ts",
        domains: [
          "businessConfig.schema",
          "eventing.commerce",
          "eventing.external",
          "installation.customInstallationSteps",
          "webhooks",
        ],
      };

      await withTempFiles(EMPTY_PROJECT, async (tempDir) => {
        const result = await ensureCommerceAppConfig(tempDir, false, options);

        expect(result.config.businessConfig?.schema).toEqual(
          COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS["businessConfig.schema"].value,
        );
        expect(result.config.eventing?.commerce).toEqual(
          COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS["eventing.commerce"].value,
        );
        expect(result.config.eventing?.external).toEqual(
          COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS["eventing.external"].value,
        );
        expect(result.config.installation?.customInstallationSteps).toEqual(
          COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS[
            "installation.customInstallationSteps"
          ].value,
        );
        expect(result.config.webhooks).toEqual(
          COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS.webhooks.value,
        );
      });
    });

    test("throws when existing config is invalid", async () => {
      await withTempFiles(INVALID_PROJECT, async (tempDir) => {
        await expect(ensureCommerceAppConfig(tempDir)).rejects.toThrow();
      });
    });

    test("preserves an existing config that cannot be loaded", async () => {
      const configPath = "app.commerce.config.ts";
      const configContent = "export default {";
      const options: InitFlags = {
        appName: "Replacement App",
        configFormat: "ts",
        domains: [],
      };

      await withTempFiles(
        {
          ...EMPTY_PROJECT,
          [configPath]: configContent,
        },
        async (tempDir) => {
          await expect(
            ensureCommerceAppConfig(tempDir, false, options),
          ).rejects.toThrow(`${COMMERCE_APP_CONFIG_FILE} is invalid`);
          await expect(
            readFile(join(tempDir, configPath), "utf-8"),
          ).resolves.toBe(configContent);
        },
      );
    });
  });

  describe("ensureAppConfig", () => {
    test("creates app.config.yaml with extensibility extension point", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(new Set(), minimalValidConfig, tempDir);

          const content = await readFile(
            join(tempDir, APP_CONFIG_FILE),
            "utf-8",
          );
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("adds configuration extension point when businessConfig.schema is in domains", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            configWithBusinessConfig,
            tempDir,
          );

          const content = await readFile(
            join(tempDir, APP_CONFIG_FILE),
            "utf-8",
          );
          expect(content).toContain(CONFIGURATION_EXTENSION_POINT_ID);
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("adds backend-ui extension point when config has backend-ui components", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(new Set(), configWithAdminUiMenu, tempDir);

          const content = await readFile(
            join(tempDir, APP_CONFIG_FILE),
            "utf-8",
          );
          expect(content).toContain(BACKEND_UI_V2_EXTENSION_POINT_ID);
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("does not add backend-ui extension point for an acl-only config", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(new Set(), configWithAdminUiAclOnly, tempDir);

          const content = await readFile(
            join(tempDir, APP_CONFIG_FILE),
            "utf-8",
          );
          expect(content).not.toContain(BACKEND_UI_V2_EXTENSION_POINT_ID);
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("does not duplicate extension points on repeated calls", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(new Set(), minimalValidConfig, tempDir);
          await ensureAppConfig(new Set(), minimalValidConfig, tempDir);

          const content = await readFile(
            join(tempDir, APP_CONFIG_FILE),
            "utf-8",
          );

          const matches = content.match(
            new RegExp(EXTENSIBILITY_EXTENSION_POINT_ID, "gu"),
          );
          expect(matches).toHaveLength(1);
        },
      );
    });

    test("writes no blank line before extensions and keeps blank lines between entries", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "name: app\n" },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            configWithBusinessConfig,
            tempDir,
          );

          expect(
            await readFile(join(tempDir, APP_CONFIG_FILE), "utf-8"),
          ).toBe(`name: app
extensions:
  # This extension is required for business configuration. Do not remove.
  commerce/configuration/1:
    $include: src/commerce-configuration-1/ext.config.yaml

  # This extension is required for app management. Do not remove.
  commerce/extensibility/1:
    $include: src/commerce-extensibility-1/ext.config.yaml
`);
        },
      );
    });

    test("writes the exact output into an empty app.config.yaml", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            { ...configWithBusinessConfig, ...configWithAdminUiMenu },
            tempDir,
          );

          expect(
            await readFile(join(tempDir, APP_CONFIG_FILE), "utf-8"),
          ).toBe(`extensions:
  # This extension is required for Admin UI. Do not remove.
  commerce/backend-ui/2:
    $include: src/commerce-backend-ui-2/ext.config.yaml

  # This extension is required for business configuration. Do not remove.
  commerce/configuration/1:
    $include: src/commerce-configuration-1/ext.config.yaml

  # This extension is required for app management. Do not remove.
  commerce/extensibility/1:
    $include: src/commerce-extensibility-1/ext.config.yaml
`);
        },
      );
    });

    test("does not add a blank line before extensions or lose entry spacing when reordering", async () => {
      await withTempFiles(
        {
          ...EMPTY_PROJECT,
          [APP_CONFIG_FILE]: `name: app
extensions:
  # This extension is required for app management. Do not remove.
  commerce/extensibility/1:
    $include: src/commerce-extensibility-1/ext.config.yaml

  # This extension is required for business configuration. Do not remove.
  commerce/configuration/1:
    $include: src/commerce-configuration-1/ext.config.yaml
`,
        },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            configWithBusinessConfig,
            tempDir,
          );

          expect(
            await readFile(join(tempDir, APP_CONFIG_FILE), "utf-8"),
          ).toBe(`name: app
extensions:
  # This extension is required for business configuration. Do not remove.
  commerce/configuration/1:
    $include: src/commerce-configuration-1/ext.config.yaml

  # This extension is required for app management. Do not remove.
  commerce/extensibility/1:
    $include: src/commerce-extensibility-1/ext.config.yaml
`);
        },
      );
    });

    test("writes all extension points in the required order", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            { ...configWithBusinessConfig, ...configWithAdminUiMenu },
            tempDir,
          );

          expect(await readAppConfigIds(tempDir)).toEqual(
            ORDERED_EXTENSION_POINTS,
          );
        },
      );
    });

    test("keeps the relative order for a subset of extension points", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [APP_CONFIG_FILE]: "" },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            configWithBusinessConfig,
            tempDir,
          );

          expect(await readAppConfigIds(tempDir)).toEqual([
            CONFIGURATION_EXTENSION_POINT_ID,
            EXTENSIBILITY_EXTENSION_POINT_ID,
          ]);
        },
      );
    });

    test("reorders extension points that are already in the file", async () => {
      await withTempFiles(
        {
          ...EMPTY_PROJECT,
          ...makeAppConfigFile([
            EXTENSIBILITY_EXTENSION_POINT_ID,
            CONFIGURATION_EXTENSION_POINT_ID,
          ]),
        },
        async (tempDir) => {
          await ensureAppConfig(
            new Set(["businessConfig.schema"]),
            { ...configWithBusinessConfig, ...configWithAdminUiMenu },
            tempDir,
          );

          expect(await readAppConfigIds(tempDir)).toEqual(
            ORDERED_EXTENSION_POINTS,
          );
        },
      );
    });

    test("throws with a manual-fix hint when app.config.yaml is unreadable", async () => {
      // Stage a directory at the app.config.yaml path to force readFile → EISDIR.
      await withTempFiles(
        { ...EMPTY_PROJECT, [`${APP_CONFIG_FILE}/.keep`]: "" },
        async (tempDir) => {
          await expect(
            ensureAppConfig(new Set(), minimalValidConfig, tempDir),
          ).rejects.toThrow(
            new RegExp(`Failed to parse ${APP_CONFIG_FILE}`, "u"),
          );
        },
      );
    });
  });

  describe("ensureInstallYaml", () => {
    test("creates install.yaml with extensibility extension point", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [INSTALL_YAML_FILE]: "" },
        async (tempDir) => {
          await ensureInstallYaml(new Set(), minimalValidConfig, tempDir);
          const content = await readFile(
            join(tempDir, INSTALL_YAML_FILE),
            "utf-8",
          );

          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("adds configuration extension point when businessConfig.schema is in domains", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [INSTALL_YAML_FILE]: "" },
        async (tempDir) => {
          await ensureInstallYaml(
            new Set(["businessConfig.schema"]),
            configWithBusinessConfig,
            tempDir,
          );
          const content = await readFile(
            join(tempDir, INSTALL_YAML_FILE),
            "utf-8",
          );

          expect(content).toContain(CONFIGURATION_EXTENSION_POINT_ID);
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("adds backend-ui extension point when config has backend-ui components", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [INSTALL_YAML_FILE]: "" },
        async (tempDir) => {
          await ensureInstallYaml(new Set(), configWithAdminUiMenu, tempDir);
          const content = await readFile(
            join(tempDir, INSTALL_YAML_FILE),
            "utf-8",
          );

          expect(content).toContain(BACKEND_UI_V2_EXTENSION_POINT_ID);
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("does not add backend-ui extension point for an acl-only config", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [INSTALL_YAML_FILE]: "" },
        async (tempDir) => {
          await ensureInstallYaml(new Set(), configWithAdminUiAclOnly, tempDir);
          const content = await readFile(
            join(tempDir, INSTALL_YAML_FILE),
            "utf-8",
          );

          expect(content).not.toContain(BACKEND_UI_V2_EXTENSION_POINT_ID);
          expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
        },
      );
    });

    test("does not duplicate extension points on repeated calls", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [INSTALL_YAML_FILE]: "" },
        async (tempDir) => {
          await ensureInstallYaml(new Set(), minimalValidConfig, tempDir);
          await ensureInstallYaml(new Set(), minimalValidConfig, tempDir);

          const content = await readFile(
            join(tempDir, INSTALL_YAML_FILE),
            "utf-8",
          );

          const matches = content.match(
            new RegExp(EXTENSIBILITY_EXTENSION_POINT_ID, "gu"),
          );

          expect(matches).toHaveLength(1);
        },
      );
    });

    test("writes no blank line before extensions and keeps blank lines between entries", async () => {
      await withTempFiles(
        { ...EMPTY_PROJECT, [INSTALL_YAML_FILE]: "name: app\n" },
        async (tempDir) => {
          await ensureInstallYaml(
            new Set(["businessConfig.schema"]),
            configWithBusinessConfig,
            tempDir,
          );

          expect(
            await readFile(join(tempDir, INSTALL_YAML_FILE), "utf-8"),
          ).toBe(`name: app
extensions:
  # This extension is required for business configuration. Do not remove.
  - extensionPointId: commerce/configuration/1

  # This extension is required for app management. Do not remove.
  - extensionPointId: commerce/extensibility/1
`);
        },
      );
    });

    test("throws with a manual-fix hint when install.yaml is unreadable", async () => {
      // Stage a directory at the install.yaml path to force readFile → EISDIR.
      await withTempFiles(
        { ...EMPTY_PROJECT, [`${INSTALL_YAML_FILE}/.keep`]: "" },
        async (tempDir) => {
          await expect(
            ensureInstallYaml(new Set(), minimalValidConfig, tempDir),
          ).rejects.toThrow(
            new RegExp(`Failed to parse ${INSTALL_YAML_FILE}`, "u"),
          );
        },
      );
    });
  });

  describe("ensurePackageJson", () => {
    test("creates package.json when missing and returns the detected exec command", async () => {
      await withTempFiles({}, async (tempDir) => {
        const result = await ensurePackageJson(tempDir);

        const written = JSON.parse(
          await readFile(join(tempDir, PACKAGE_JSON_FILE), "utf-8"),
        );
        expect(written).toMatchObject({
          name: "my-commerce-app",
          private: true,
          version: "1.0.0",
        });
        expect(written.scripts).toBeUndefined();
        expect(result.execCommand).toBe(getExecCommand(result.packageManager));
      });
    });

    test("returns an existing package.json unchanged when postinstall is not set", async () => {
      await withTempProject(EMPTY_PROJECT, async (tempDir) => {
        const result = await ensurePackageJson(tempDir);

        const written = JSON.parse(
          await readFile(join(tempDir, PACKAGE_JSON_FILE), "utf-8"),
        );
        expect(written.scripts?.postinstall).toBeUndefined();
        expect(result.execCommand).toBe(getExecCommand(result.packageManager));
      });
    });

    test.each([
      {
        execCommand: "npx",
        lockFile: ["package-lock.json", "{}"] as const,
        packageManager: "npm",
      },
      {
        execCommand: "pnpm exec",
        lockFile: ["pnpm-lock.yaml", "lockfileVersion: '9.0'"] as const,
        packageManager: "pnpm",
      },
      {
        execCommand: "yarn exec",
        lockFile: ["yarn.lock", ""] as const,
        packageManager: "yarn",
      },
      {
        execCommand: "bun x",
        lockFile: ["bun.lockb", ""] as const,
        packageManager: "bun",
      },
    ])(
      "detects $packageManager from $lockFile.0 and returns the matching exec command",
      async ({ execCommand, lockFile, packageManager }) => {
        await withTempProject(
          {
            ...EMPTY_PROJECT,
            [lockFile[0]]: lockFile[1],
          },
          async (tempDir) => {
            const result = await ensurePackageJson(tempDir);

            expect(result.packageManager).toBe(packageManager);
            expect(result.execCommand).toBe(execCommand);
          },
        );
      },
    );
  });

  describe("writePostinstallHook", () => {
    test("adds postinstall script when package.json has no postinstall", async () => {
      await withTempProject(EMPTY_PROJECT, async (tempDir) => {
        const { execCommand } = await ensurePackageJson(tempDir);
        await writePostinstallHook(execCommand, tempDir);

        const written = JSON.parse(
          await readFile(join(tempDir, PACKAGE_JSON_FILE), "utf-8"),
        );
        expect(written.scripts.postinstall).toBe(
          `${execCommand} aio-commerce-lib-app hooks postinstall`,
        );
      });
    });

    test("leaves package.json untouched when postinstall is already configured", async () => {
      const execCommand = "npx";
      const original = JSON.stringify({
        scripts: {
          postinstall: `${execCommand} aio-commerce-lib-app hooks postinstall`,
        },
        type: "module",
      });

      await withTempProject(
        { [PACKAGE_JSON_FILE]: original },
        async (tempDir) => {
          await writePostinstallHook(execCommand, tempDir);

          const after = await readFile(
            join(tempDir, PACKAGE_JSON_FILE),
            "utf-8",
          );
          expect(after).toBe(original);
        },
      );
    });

    test("appends to an existing different postinstall script", async () => {
      const packageJson = JSON.stringify({
        scripts: { postinstall: "echo hello" },
        type: "module",
      });

      await withTempProject(
        { [PACKAGE_JSON_FILE]: packageJson },
        async (tempDir) => {
          const { execCommand } = await ensurePackageJson(tempDir);
          await writePostinstallHook(execCommand, tempDir);

          const written = JSON.parse(
            await readFile(join(tempDir, PACKAGE_JSON_FILE), "utf-8"),
          );
          expect(written.scripts.postinstall).toBe(
            `echo hello && ${execCommand} aio-commerce-lib-app hooks postinstall`,
          );
        },
      );
    });
  });

  describe("runGeneration", () => {
    test("always generates the app-config action and manifest", async () => {
      await withGeneratedProject(minimalValidConfig, (tempDir) => {
        expect(existsSync(extensibilityActionFile(tempDir, "app-config"))).toBe(
          true,
        );
        expect(existsSync(generatedManifestFile(tempDir))).toBe(true);
      });
    });

    test("generates installation but not business config actions for a minimal config", async () => {
      await withGeneratedProject(minimalValidConfig, (tempDir) => {
        expect(
          existsSync(extensibilityActionFile(tempDir, "installation")),
        ).toBe(true);
        expect(existsSync(businessConfigActionFile(tempDir, "config"))).toBe(
          false,
        );
        expect(
          existsSync(businessConfigActionFile(tempDir, "scope-tree")),
        ).toBe(false);
        expect(existsSync(generatedSchemaFile(tempDir))).toBe(false);
      });
    });

    test.each([
      {
        config: configWithCustomInstallationSteps,
        domain: "installation.customInstallationSteps",
      },
      { config: configWithCommerceEventing, domain: "eventing.commerce" },
      { config: configWithExternalEventing, domain: "eventing.external" },
      { config: configWithWebhooks, domain: "webhooks" },
      { config: configWithAdminUiSingleGrid, domain: "adminUi" },
    ])(
      "generates the installation action when $domain is configured",
      async ({ config }) => {
        await withGeneratedProject(config, (tempDir) => {
          expect(
            existsSync(extensibilityActionFile(tempDir, "installation")),
          ).toBe(true);
        });
      },
    );

    test("generates business configuration actions and schema when businessConfig.schema is configured", async () => {
      await withGeneratedProject(configWithBusinessConfig, (tempDir) => {
        expect(existsSync(businessConfigActionFile(tempDir, "config"))).toBe(
          true,
        );
        expect(
          existsSync(businessConfigActionFile(tempDir, "scope-tree")),
        ).toBe(true);
        expect(existsSync(generatedSchemaFile(tempDir))).toBe(true);
      });
    });

    test("throws when an underlying generator fails", async () => {
      const spy = vi
        .spyOn(manifestCommand, "run")
        .mockRejectedValueOnce(new Error("boom"));

      await withTempProject(
        { ...EMPTY_PROJECT, ...makeTemplateFiles() },
        async (tempDir) => {
          await expect(
            runGeneration(configWithBusinessConfig, "npx", tempDir),
          ).rejects.toThrow();
        },
      );

      spy.mockRestore();
    });
  });
});
