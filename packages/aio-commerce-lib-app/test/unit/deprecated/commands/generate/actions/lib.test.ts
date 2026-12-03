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

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { afterEach, describe, expect, test, vi } from "vitest";
import { parseDocument } from "yaml";

import { EXTENSIBILITY_EXTENSION_POINT_ID } from "#deprecated/commands/constants";
import {
  CUSTOM_IMPORTS_PLACEHOLDER,
  CUSTOM_SCRIPTS_LOADER_PLACEHOLDER,
  CUSTOM_SCRIPTS_MAP_PLACEHOLDER,
} from "#deprecated/commands/generate/actions/constants";
import {
  applyCustomScripts,
  generateCustomScriptsTemplate,
  readExtConfig,
  removeLegacyImsInputs,
  removeLegacyLogLevelInputs,
  updateExtConfig,
} from "#deprecated/commands/generate/actions/lib";
import {
  CUSTOM_SCRIPTS_TEMPLATE,
  INSTALLATION_ACTION_TEMPLATE,
} from "#project/templates";
import {
  configWithCustomInstallationSteps,
  minimalValidConfig,
} from "#test/fixtures/config";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

vi.mock("@aio-commerce-sdk/scripting-utils/project", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@aio-commerce-sdk/scripting-utils/project")
    >();
  return {
    ...actual,
    makeOutputDirFor: vi.fn(() => Promise.resolve("/fake/output/dir")),
  };
});

vi.mock(
  "@aio-commerce-sdk/scripting-utils/yaml/index",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("@aio-commerce-sdk/scripting-utils/yaml/index")
    >()),
    readYamlFile: vi.fn(),
  }),
);

afterEach(() => {
  vi.clearAllMocks();
});

describe("readExtConfig", () => {
  test("throws a helpful error when ext.config.yaml is missing", async () => {
    const { readYamlFile } = await import(
      "@aio-commerce-sdk/scripting-utils/yaml/index"
    );

    vi.mocked(readYamlFile).mockRejectedValue(new Error("ENOENT"));

    await expect(
      readExtConfig(EXTENSIBILITY_EXTENSION_POINT_ID, "/fake/project/root"),
    ).rejects.toThrow(
      "Could not read ext.config.yaml for commerce/extensibility/1",
    );
  });
});

describe("removeLegacyImsInputs", () => {
  test("removes legacy IMS inputs only from actions with include-ims-credentials", () => {
    const doc = parseDocument(`
runtimeManifest:
  packages:
    app-management:
      actions:
        annotated:
          inputs:
            AIO_COMMERCE_AUTH_IMS_CLIENT_ID: $AIO_COMMERCE_AUTH_IMS_CLIENT_ID
            AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS: $AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS
            PAYMENT_API_KEY: $PAYMENT_API_KEY
        plain:
          inputs:
            AIO_COMMERCE_AUTH_IMS_ORG_ID: $AIO_COMMERCE_AUTH_IMS_ORG_ID
`);

    removeLegacyImsInputs(doc, {
      runtimeManifest: {
        packages: {
          "app-management": {
            actions: {
              annotated: {
                annotations: { "include-ims-credentials": true },
                function: "annotated.js",
              },
              "new-action": {
                annotations: { "include-ims-credentials": true },
                function: "new-action.js",
              },
              plain: { function: "plain.js" },
            },
          },
        },
      },
    });

    const { actions } = doc.toJS().runtimeManifest.packages["app-management"];
    expect(actions.annotated.inputs).toEqual({
      PAYMENT_API_KEY: "$PAYMENT_API_KEY",
    });
    expect(actions.plain.inputs).toEqual({
      AIO_COMMERCE_AUTH_IMS_ORG_ID: "$AIO_COMMERCE_AUTH_IMS_ORG_ID",
    });
  });
});

describe("removeLegacyLogLevelInputs", () => {
  test("migrates legacy inputs when updating the generated extension manifest", async () => {
    const { readYamlFile } = await import(
      "@aio-commerce-sdk/scripting-utils/yaml/index"
    );
    const doc = parseDocument(`
runtimeManifest:
  packages:
    app-management:
      inputs:
        PACKAGE_KEY: $PACKAGE_KEY
      actions:
        app-config:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
            ACTION_KEY: $ACTION_KEY
        association:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
        installation:
          inputs:
            LOG_LEVEL: debug
`);
    vi.mocked(readYamlFile).mockResolvedValue(doc);

    await withTempFiles(
      { "src/commerce-extensibility-1/ext.config.yaml": "" },
      async (projectRoot) => {
        await updateExtConfig(
          minimalValidConfig,
          EXTENSIBILITY_EXTENSION_POINT_ID,
          projectRoot,
        );
        const output = parseDocument(
          await readFile(
            join(projectRoot, "src/commerce-extensibility-1/ext.config.yaml"),
            "utf8",
          ),
        ).toJS();
        const pkg = output.runtimeManifest.packages["app-management"];

        expect(pkg.inputs).toEqual({
          LOG_LEVEL: "$LOG_LEVEL",
          PACKAGE_KEY: "$PACKAGE_KEY",
        });
        expect(pkg.actions["app-config"].inputs).toEqual({
          ACTION_KEY: "$ACTION_KEY",
        });
        expect(pkg.actions.association.inputs).toBeUndefined();
        expect(pkg.actions.installation.inputs).toEqual({ LOG_LEVEL: "debug" });
      },
    );
  });

  test("removes only generated LOG_LEVEL inputs for generated actions with package defaults", () => {
    const doc = parseDocument(`
runtimeManifest:
  packages:
    app-management:
      actions:
        generated:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
            PAYMENT_API_KEY: $PAYMENT_API_KEY
        customized:
          inputs:
            LOG_LEVEL: debug
        unmanaged:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
    other-package:
      actions:
        plain:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
`);

    const extConfig = {
      runtimeManifest: {
        packages: {
          "app-management": {
            actions: {
              customized: { function: "customized.js" },
              generated: { function: "generated.js" },
              missing: { function: "missing.js" },
            },
            inputs: { LOG_LEVEL: "$LOG_LEVEL" },
          },
          "other-package": {
            actions: { plain: { function: "plain.js" } },
          },
        },
      },
    };

    removeLegacyLogLevelInputs(doc, extConfig);
    removeLegacyLogLevelInputs(doc, extConfig);

    const { packages } = doc.toJS().runtimeManifest;
    expect(packages["app-management"].actions.generated.inputs).toEqual({
      PAYMENT_API_KEY: "$PAYMENT_API_KEY",
    });
    expect(packages["app-management"].actions.customized.inputs).toEqual({
      LOG_LEVEL: "debug",
    });
    expect(packages["app-management"].actions.unmanaged.inputs).toEqual({
      LOG_LEVEL: "$LOG_LEVEL",
    });
    expect(packages["other-package"].actions.plain.inputs).toEqual({
      LOG_LEVEL: "$LOG_LEVEL",
    });
  });

  test("handles configurations without runtime packages", () => {
    const doc = parseDocument("{}");
    removeLegacyLogLevelInputs(doc, {});
    expect(doc.toJS()).toEqual({});
  });
});

describe("applyCustomScripts", () => {
  describe("when no custom installation steps are configured", () => {
    test("should not replace args or import customScriptsLoader", async () => {
      const scriptsTemplate = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        minimalValidConfig,
        "/fake/project/root",
      );

      const result = applyCustomScripts(
        INSTALLATION_ACTION_TEMPLATE,
        scriptsTemplate,
      );

      expect(result).toContain("const args = { appConfig };");
      expect(result).toContain("// No custom installation scripts configured");
      expect(result).not.toContain("defineCustomScriptsLoader");
      expect(result).not.toContain(CUSTOM_SCRIPTS_LOADER_PLACEHOLDER);
    });
  });

  describe("when custom installation steps are configured", () => {
    test("should replace args with customScriptsLoader and import the loader", async () => {
      const scriptsTemplate = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        configWithCustomInstallationSteps,
        "/fake/project/root",
      );

      const result = applyCustomScripts(
        INSTALLATION_ACTION_TEMPLATE,
        scriptsTemplate,
      );

      expect(result).toContain("defineCustomScriptsLoader");
      expect(result).toContain(
        "const args = { appConfig, customScriptsLoader };",
      );

      expect(result).not.toContain(CUSTOM_SCRIPTS_LOADER_PLACEHOLDER);
    });
  });

  describe("edge cases", () => {
    test("should handle empty installation object", async () => {
      const appManifest: Partial<CommerceAppConfigOutputModel> = {
        installation: {},
      };

      const scriptsTemplate = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        appManifest as CommerceAppConfigOutputModel,
        "/fake/project/root",
      );

      const result = applyCustomScripts(
        INSTALLATION_ACTION_TEMPLATE,
        scriptsTemplate,
      );

      expect(result).toContain("const args = { appConfig };");
      expect(result).toContain("// No custom installation scripts configured");
      expect(result).not.toContain("defineCustomScriptsLoader");
    });
  });
});

describe("generateCustomScriptsTemplate", () => {
  describe("when no custom installation steps are configured", () => {
    test("should return null", async () => {
      const result = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        minimalValidConfig,
        "/fake/project/root",
      );

      expect(result).toBeNull();
    });
  });

  describe("when custom installation steps are configured", () => {
    test("should generate import statements for each script and script map", async () => {
      const result = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        configWithCustomInstallationSteps,
        "/fake/project/root",
      );

      const expectedImports = [
        'import * as customScript0 from "../../../../../demo-success.js";',
        'import * as customScript1 from "../../../../../demo-error.js";',
      ];

      const expectedScriptMapEntries = [
        '"./demo-success.js": customScript0,',
        '"./demo-error.js": customScript1,',
      ];

      expect(result).not.toContain(CUSTOM_IMPORTS_PLACEHOLDER);
      expect(result).not.toContain(CUSTOM_SCRIPTS_MAP_PLACEHOLDER);

      for (const entry of expectedScriptMapEntries) {
        expect(result).toContain(entry);
      }

      for (const importStatement of expectedImports) {
        expect(result).toContain(importStatement);
      }
    });
  });

  describe("edge cases", () => {
    test("should handle empty installation object", async () => {
      const appManifest: Partial<CommerceAppConfigOutputModel> = {
        installation: {},
      };

      const result = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        appManifest as CommerceAppConfigOutputModel,
        "/fake/project/root",
      );

      expect(result).toBeNull();
    });

    test("prefixes a bare relative import path with './' when the script resolves inside the generated actions dir", async () => {
      const appManifest: Partial<CommerceAppConfigOutputModel> = {
        installation: {
          customInstallationSteps: [
            {
              description: "Script inside the generated actions dir",
              name: "Nested",
              script:
                "src/commerce-extensibility-1/.generated/actions/app-management/nested.js",
            },
          ],
        },
      };

      const result = await generateCustomScriptsTemplate(
        CUSTOM_SCRIPTS_TEMPLATE,
        appManifest as CommerceAppConfigOutputModel,
        "/fake/project/root",
      );

      expect(result).toContain('import * as customScript0 from "./nested.js"');
    });
  });
});
