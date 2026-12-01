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

import { describeProject } from "#project/describe";
import {
  configWithAdminUiMenu,
  configWithCustomInstallationSteps,
  configWithDynamicListOptions,
  configWithEventingAndWebhooks,
  configWithWorkerMassActions,
  minimalValidConfig,
} from "#test/fixtures/config";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

const JS_SOURCE = { hasNamedExports: false, path: "app.commerce.config.js" };
const TS_SOURCE = { hasNamedExports: false, path: "app.commerce.config.ts" };

const configWithPasswordField = {
  ...minimalValidConfig,
  businessConfig: {
    schema: [
      { default: "", label: "API key", name: "apiKey", type: "password" },
    ],
  },
} satisfies CommerceAppConfigOutputModel;

describe("describeProject", () => {
  test("declares the extensibility extension point that every app needs", () => {
    const { extensions } = describeProject(minimalValidConfig, JS_SOURCE);

    expect(extensions).toEqual([
      {
        extConfigPath: "src/commerce-extensibility-1/ext.config.yaml",
        extensionPointId: "commerce/extensibility/1",
        hooks: {
          "post-app-deploy":
            "aio commerce app hooks post-app-deploy --extension commerce/extensibility/1",
          "pre-app-build":
            "aio commerce app hooks pre-app-build --extension commerce/extensibility/1",
        },
        obsoleteInputs: [
          {
            action: "app-management/app-config",
            input: "LOG_LEVEL",
            value: "$LOG_LEVEL",
          },
          ...[
            "AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
            "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS",
            "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID",
            "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL",
            "AIO_COMMERCE_AUTH_IMS_ORG_ID",
            "AIO_COMMERCE_AUTH_IMS_SCOPES",
          ].map((input) => ({ action: "app-management/association", input })),
          {
            action: "app-management/association",
            input: "LOG_LEVEL",
            value: "$LOG_LEVEL",
          },
          ...[
            "AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
            "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS",
            "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID",
            "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL",
            "AIO_COMMERCE_AUTH_IMS_ORG_ID",
            "AIO_COMMERCE_AUTH_IMS_SCOPES",
          ].map((input) => ({
            action: "app-management/installation",
            input,
          })),
          {
            action: "app-management/installation",
            input: "LOG_LEVEL",
            value: "$LOG_LEVEL",
          },
        ],
        packages: {
          "app-management": {
            actions: {
              "app-config": {
                annotations: { final: true, "require-adobe-auth": true },
                defaults: { runtime: "nodejs:26" },
                function: ".generated/actions/app-management/app-config.js",
                inputs: {},
                web: "yes",
              },
              association: {
                annotations: {
                  final: true,
                  "include-ims-credentials": true,
                  "require-adobe-auth": true,
                },
                defaults: { runtime: "nodejs:26" },
                function: ".generated/actions/app-management/association.js",
                inputs: {},
                web: "yes",
              },
              installation: {
                annotations: {
                  final: true,
                  "include-ims-credentials": true,
                  "require-adobe-auth": true,
                },
                defaults: { runtime: "nodejs:26" },
                function: ".generated/actions/app-management/installation.js",
                inputs: {},
                limits: { timeout: 600_000 },
                web: "yes",
              },
            },
            inputs: { LOG_LEVEL: "$LOG_LEVEL" },
            license: "Apache-2.0",
          },
        },
        view: [],
        workerProcess: [
          "app-management/app-config",
          "app-management/association",
          "app-management/installation",
        ],
      },
    ]);
  });

  test("declares the old hook commands obsolete for every extension point, not only the declared ones", () => {
    const { extensions, obsoleteHookCommands } = describeProject(
      minimalValidConfig,
      JS_SOURCE,
    );

    expect(obsoleteHookCommands).toEqual(["aio-commerce-lib-app hooks"]);
    expect(extensions.map(({ extensionPointId }) => extensionPointId)).toEqual([
      "commerce/extensibility/1",
    ]);
  });

  test("lists the extension points in the order app.config.yaml needs", () => {
    const config = {
      ...configWithAdminUiMenu,
      businessConfig: configWithPasswordField.businessConfig,
    };

    const { extensions } = describeProject(config, JS_SOURCE);

    expect(extensions.map(({ extensionPointId }) => extensionPointId)).toEqual([
      "commerce/backend-ui/2",
      "commerce/configuration/1",
      "commerce/extensibility/1",
    ]);
  });

  test("gives the actions the encryption key and asks for it when the business config has a password field", () => {
    const { after, extensions } = describeProject(
      configWithPasswordField,
      JS_SOURCE,
    );

    const actionInputs = extensions.flatMap(({ packages }) =>
      Object.entries(packages["app-management"].actions).map(
        ([name, { inputs }]) => [name, inputs],
      ),
    );

    expect(actionInputs).toEqual([
      [
        "config",
        {
          AIO_COMMERCE_CONFIG_ENCRYPTION_KEY:
            "$AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
        },
      ],
      ["scope-tree", {}],
      ["app-config", {}],
      ["association", {}],
      [
        "installation",
        {
          AIO_COMMERCE_CONFIG_ENCRYPTION_KEY:
            "$AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
        },
      ],
    ]);
    expect(after.encryptionKey).toBe(true);
  });

  test("generates the manifest and a module that re-exports it for a static config", () => {
    const { files, package: packageNeeds } = describeProject(
      minimalValidConfig,
      JS_SOURCE,
    );

    expect(
      JSON.parse(
        files.generated[
          "src/commerce-extensibility-1/.generated/app.commerce.manifest.json"
        ],
      ),
    ).toEqual(minimalValidConfig);
    expect(
      files.generated[
        "src/commerce-extensibility-1/.generated/app.commerce.config.js"
      ],
    ).toBe(
      [
        "// This file has been auto-generated by `@adobe/aio-commerce-lib-app`",
        "// Do not modify this file directly",
        "",
        'import appConfig from "./app.commerce.manifest.json" with { type: "json" };',
        "",
        'export default /** @type {import("@adobe/aio-commerce-lib-app/config").CommerceAppConfig} */ (appConfig);',
        "",
      ].join("\n"),
    );
    expect(packageNeeds.imports).toEqual({
      "#app.commerce.config":
        "./src/commerce-extensibility-1/.generated/app.commerce.config.js",
    });
  });

  test("re-exports the JavaScript config and drops the JSON files when the schema has dynamic options", () => {
    const { files } = describeProject(configWithDynamicListOptions, JS_SOURCE);

    expect(
      files.generated[
        "src/commerce-extensibility-1/.generated/app.commerce.config.js"
      ],
    ).toBe(
      [
        "// This file has been auto-generated by `@adobe/aio-commerce-lib-app`",
        "// Do not modify this file directly",
        "",
        'import appConfig from "../../../app.commerce.config.js";',
        "",
        'export * from "../../../app.commerce.config.js";',
        "export default appConfig;",
        "",
      ].join("\n"),
    );
    expect(files.obsolete).toEqual([
      "src/commerce-extensibility-1/.generated/app.commerce.manifest.json",
      "src/commerce-configuration-1/.generated/configuration-schema.json",
    ]);
  });

  test("asks for a bundle of a TypeScript config that has named exports", () => {
    const { after, files } = describeProject(minimalValidConfig, {
      hasNamedExports: true,
      path: "app.commerce.config.ts",
    });

    expect(after.bundleAppConfig).toEqual({
      entry: "app.commerce.config.ts",
      outfile: "src/commerce-extensibility-1/.generated/app.commerce.config.js",
    });
    expect(Object.keys(files.generated)).not.toContain(
      "src/commerce-extensibility-1/.generated/app.commerce.config.js",
    );
  });

  test("loads the custom installation scripts in the installation action", () => {
    const { files } = describeProject(
      configWithCustomInstallationSteps,
      JS_SOURCE,
    );

    const installation =
      files.generated[
        "src/commerce-extensibility-1/.generated/actions/app-management/installation.js"
      ];

    expect(installation).toContain(
      'import * as customScript0 from "../../../../../demo-success.js";',
    );
    expect(installation).toContain('      "./demo-error.js": customScript1,');
    expect(installation).toContain(
      "const args = { appConfig, customScriptsLoader };",
    );
  });

  test("declares the Admin UI view, its web-src scaffold and its import alias", () => {
    const {
      extensions,
      files,
      package: packageNeeds,
    } = describeProject(configWithAdminUiMenu, JS_SOURCE);

    expect(extensions[0]).toMatchObject({
      hooks: {
        "pre-app-build":
          "aio commerce app hooks pre-app-build --extension commerce/backend-ui/2",
        "pre-app-dev":
          "aio commerce app hooks pre-app-dev --extension commerce/backend-ui/2",
        "pre-app-run":
          "aio commerce app hooks pre-app-run --extension commerce/backend-ui/2",
      },
      extensionPointId: "commerce/backend-ui/2",
      view: ["index.html"],
      web: "web-src",
      workerProcess: [],
    });
    expect(
      files.scaffolds.map((scaffold) => Object.keys(scaffold.files)),
    ).toEqual([
      [
        "src/commerce-backend-ui-2/web-src/index.css",
        "src/commerce-backend-ui-2/web-src/index.html",
        "src/commerce-backend-ui-2/web-src/src/app.jsx",
        "src/commerce-backend-ui-2/web-src/src/components/welcome.jsx",
        "src/commerce-backend-ui-2/web-src/src/pages/main-page.jsx",
      ],
      ["src/commerce-backend-ui-2/web-src/.babelrc"],
    ]);
    expect(files.scaffolds[0].unlessExists).toEqual([
      "src/commerce-backend-ui-2/web-src/index.html",
    ]);
    expect(
      files.scaffolds[0].files["src/commerce-backend-ui-2/web-src/index.html"],
    ).toContain("<title>Test App</title>");
    expect(packageNeeds.imports).toMatchObject({
      "#web/*": "./src/commerce-backend-ui-2/web-src/src/*",
    });
  });

  test("declares no web-src for an Admin UI with only worker actions", () => {
    const { extensions, files } = describeProject(
      configWithWorkerMassActions,
      JS_SOURCE,
    );

    expect(extensions[0]).toMatchObject({
      view: [],
      workerProcess: ["customers/export-customers"],
    });
    expect(extensions[0]).not.toHaveProperty("web");
    expect(files.scaffolds).toEqual([]);
  });

  test.each([
    { expected: true, source: TS_SOURCE },
    { expected: false, source: JS_SOURCE },
  ])(
    "declares TypeScript actions for $source.path: $expected",
    ({ expected, source }) => {
      expect(
        describeProject(minimalValidConfig, source).typeScriptActions,
      ).toBe(expected);
    },
  );

  test("scaffolds the root tsconfig.json and the typecheck script for a TypeScript config", () => {
    const { files, package: packageNeeds } = describeProject(
      minimalValidConfig,
      TS_SOURCE,
    );

    expect(Object.keys(files.scaffolds[0].files)).toEqual(["tsconfig.json"]);
    expect(packageNeeds.scripts).toEqual([
      {
        command: "tsc --noEmit -p tsconfig.json",
        name: "typecheck:actions",
        partOf: "typecheck",
      },
    ]);
    expect(Object.keys(packageNeeds.devDependencies ?? {})).toEqual([
      "@tsconfig/bases",
      "@types/node",
      "typescript",
    ]);
  });

  test("scaffolds the web-src in TypeScript for a TypeScript config", () => {
    const { files } = describeProject(configWithAdminUiMenu, TS_SOURCE);
    const webSrc = files.scaffolds[1].files;

    expect(Object.keys(webSrc)).toContain(
      "src/commerce-backend-ui-2/web-src/src/app.tsx",
    );
    expect(webSrc["src/commerce-backend-ui-2/web-src/src/app.tsx"]).toContain(
      'from "#web/pages/main-page.tsx"',
    );
    expect(files.scaffolds[1].package?.scripts).toEqual([
      {
        command:
          "tsc --noEmit -p src/commerce-backend-ui-2/web-src/tsconfig.json",
        name: "typecheck:web-src",
        partOf: "typecheck",
      },
    ]);
  });

  test("lists the actions the config references, and requires web actions for webhooks", () => {
    const { actionReferences } = describeProject(
      configWithEventingAndWebhooks,
      JS_SOURCE,
    );

    expect(actionReferences).toEqual([
      {
        action: "my-package/handle-order",
        configPath: "eventing.commerce.0.events.0.runtimeActions.0",
        extensionPointId: "commerce/extensibility/1",
        web: false,
      },
      {
        action: "my-package/handle-external-event",
        configPath: "eventing.external.0.events.0.runtimeActions.0",
        extensionPointId: "commerce/extensibility/1",
        web: false,
      },
      {
        action: "my-package/handle-webhook",
        configPath: "webhooks.0.runtimeAction",
        extensionPointId: "commerce/extensibility/1",
        web: true,
      },
    ]);
  });

  test("declares lib-config as a dependency when the app has a business config schema", () => {
    const { package: packageNeeds } = describeProject(
      configWithPasswordField,
      JS_SOURCE,
    );

    expect(Object.keys(packageNeeds.dependencies ?? {})).toEqual([
      "@adobe/aio-commerce-lib-config",
    ]);
  });
});
