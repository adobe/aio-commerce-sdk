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

import { join } from "node:path";

import { withTempFiles } from "@aio-commerce-sdk/scripting-utils/filesystem";
import { createOrUpdateExtConfig } from "@aio-commerce-sdk/scripting-utils/yaml";
import { describe, expect, test } from "vitest";

import { PACKAGE_NAME } from "#commands/constants";
import {
  buildAdminUiV2ExtConfig,
  buildAppManagementExtConfig,
  buildBusinessConfigurationExtConfig,
  collectUniqueRuntimeActions,
  getRuntimeActions,
  requiresWebSource,
} from "#commands/generate/actions/config";
import {
  configWithAdminUiAllGrids,
  configWithAdminUiInvoiceCreditMemoShipmentGrids,
  configWithAdminUiMenu,
  configWithAdminUiNewsletterGrid,
  configWithAdminUiSingleGrid,
  configWithCommerceEventing,
  configWithCreditMemoViewButtons,
  configWithCustomAttributeGridColumns,
  configWithCustomInstallationSteps,
  configWithExternalEventing,
  configWithFullAdminUiV2,
  configWithInvoiceViewButtons,
  configWithMultipleWorkerMassActions,
  configWithOrderViewButtons,
  configWithOrderViewTypeButtons,
  configWithOrderWorkerTypeButtons,
  configWithRmaViewButtons,
  configWithViewMassActions,
  configWithWebhooks,
  minimalValidConfig,
} from "#test/fixtures/config";

const EXTENSIBILITY_EXTENSION_MATCHER = /EXTENSION=extensibility\/1/u;
const CONFIGURATION_EXTENSION_MATCHER = /EXTENSION=configuration\/1/u;
const BACKEND_UI_V2_EXTENSION_MATCHER = /EXTENSION=backend-ui\/2/u;

describe("buildAppManagementExtConfig", () => {
  test.each([
    {
      build: () => buildAppManagementExtConfig(minimalValidConfig),
      names: ["app-config", "app-data", "association", "installation"],
    },
    {
      build: buildBusinessConfigurationExtConfig,
      names: ["config", "scope-tree"],
    },
  ])(
    "generates Node 26 runtime actions for $names",
    async ({ build, names }) => {
      await withTempFiles({}, async (tempDir) => {
        const doc = await createOrUpdateExtConfig(
          join(tempDir, "ext.config.yaml"),
          build(),
        );
        const { actions } = doc.toJS().runtimeManifest.packages[PACKAGE_NAME];

        for (const name of names) {
          expect(actions[name].runtime).toBe("nodejs:26");
        }
      });
    },
  );

  test.each([
    {
      build: () => buildAppManagementExtConfig(minimalValidConfig),
      names: ["app-config", "app-data", "association", "installation"],
    },
    {
      build: buildBusinessConfigurationExtConfig,
      names: ["config", "scope-tree"],
    },
  ])(
    "generates package-level LOG_LEVEL for $names",
    async ({ build, names }) => {
      await withTempFiles({}, async (tempDir) => {
        const doc = await createOrUpdateExtConfig(
          join(tempDir, "ext.config.yaml"),
          build(),
        );
        const pkg = doc.toJS().runtimeManifest.packages[PACKAGE_NAME];

        expect(pkg.inputs).toEqual({ LOG_LEVEL: "$LOG_LEVEL" });
        for (const name of names) {
          expect(pkg.actions[name].inputs?.LOG_LEVEL).toBeUndefined();
        }
      });
    },
  );

  test("declares LOG_LEVEL at the package level", () => {
    const result = buildAppManagementExtConfig(minimalValidConfig);
    const appManagementPackage =
      result.runtimeManifest?.packages?.[PACKAGE_NAME];

    expect(appManagementPackage?.inputs).toEqual({
      LOG_LEVEL: "$LOG_LEVEL",
    });
    expect(appManagementPackage?.actions?.["app-config"]).toEqual(
      expect.objectContaining({
        function: expect.any(String),
      }),
    );
    expect(
      appManagementPackage?.actions?.["app-config"]?.inputs,
    ).toBeUndefined();
    expect(appManagementPackage?.actions?.association).toEqual(
      expect.objectContaining({
        function: expect.any(String),
      }),
    );
    expect(appManagementPackage?.actions?.association?.inputs).toBeUndefined();
    expect(appManagementPackage?.actions?.installation?.inputs).toBeUndefined();
  });

  test("app-config action is included with minimal config", () => {
    const result = buildAppManagementExtConfig(minimalValidConfig);

    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;
    expect(actions?.["app-config"]).toBeDefined();
  });

  test("includes installation action for minimal config", () => {
    const result = buildAppManagementExtConfig(minimalValidConfig);

    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;
    expect(actions?.installation).toBeDefined();
  });

  test.concurrent.each([
    { config: configWithCommerceEventing, label: "commerce eventing" },
    { config: configWithExternalEventing, label: "external eventing" },
    {
      config: configWithCustomInstallationSteps,
      label: "custom installation steps",
    },
    { config: configWithWebhooks, label: "webhooks" },
    { config: configWithViewMassActions, label: "adminUi" },
  ])("includes installation action when $label is configured", ({ config }) => {
    const result = buildAppManagementExtConfig(config);

    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;
    expect(actions?.installation).toBeDefined();
  });

  test.concurrent.each([
    { config: configWithCommerceEventing, label: "commerce eventing" },
    { config: configWithExternalEventing, label: "external eventing" },
    {
      config: configWithCustomInstallationSteps,
      label: "custom installation steps",
    },
    { config: configWithWebhooks, label: "webhooks" },
    { config: configWithViewMassActions, label: "adminUi" },
  ])(
    "includes installation workerProcess entry when $label is configured",
    ({ config }) => {
      const result = buildAppManagementExtConfig(config);
      const workerImpls =
        result.operations?.workerProcess?.map((worker) => worker.impl) ?? [];

      expect(workerImpls).toContain("app-management/installation");
    },
  );

  test.each(["association", "installation"])(
    "%s action includes IMS credentials via annotation",
    (name) => {
      const result = buildAppManagementExtConfig(minimalValidConfig);
      const action =
        result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.[name];

      expect(action?.annotations?.["include-ims-credentials"]).toBe(true);
      expect(action?.inputs?.AIO_COMMERCE_AUTH_IMS_CLIENT_ID).toBeUndefined();
    },
  );

  test("installation action includes encryption key input when schema has password fields", () => {
    const configWithPassword = {
      ...configWithCommerceEventing,
      businessConfig: {
        schema: [
          {
            default: "" as const,
            label: "Secret",
            name: "secret",
            type: "password" as const,
          },
        ],
      },
    };

    const result = buildAppManagementExtConfig(configWithPassword);
    const installAction =
      result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.installation;

    expect(installAction?.inputs?.AIO_COMMERCE_CONFIG_ENCRYPTION_KEY).toBe(
      "$AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
    );

    const appDataAction =
      result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.["app-data"];
    expect(appDataAction?.inputs).toMatchObject({
      AIO_CLI_ENV: "$AIO_CLI_ENV",
      AIO_COMMERCE_CONFIG_ENCRYPTION_KEY: "$AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
    });
  });

  test("installation action omits encryption key input when no password fields", () => {
    const result = buildAppManagementExtConfig(configWithCommerceEventing);
    const installAction =
      result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.installation;

    expect(
      installAction?.inputs?.AIO_COMMERCE_CONFIG_ENCRYPTION_KEY,
    ).toBeUndefined();
    expect(
      result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.["app-data"]
        ?.inputs?.AIO_COMMERCE_CONFIG_ENCRYPTION_KEY,
    ).toBeUndefined();
  });

  test("all actions are web:yes", () => {
    const result = buildAppManagementExtConfig(configWithCommerceEventing);
    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;

    for (const action of Object.values(actions ?? {})) {
      expect(action.web).toBe("yes");
    }
  });

  test.each(["pre-app-build", "post-app-deploy"] as const)(
    "%s hook uses extensibility/1",
    (hookName) => {
      const result = buildAppManagementExtConfig(configWithCommerceEventing);
      const hook = result.hooks?.[hookName] ?? "";

      expect(hook).toMatch(EXTENSIBILITY_EXTENSION_MATCHER);
    },
  );

  test("declares workerProcess operations for each runtime action", () => {
    const result = buildAppManagementExtConfig(configWithCommerceEventing);
    const workerImpls =
      result.operations?.workerProcess?.map((worker) => worker) ?? [];

    expect(workerImpls).toEqual([
      { impl: "app-management/app-config", type: "action" },
      { impl: "app-management/association", type: "action" },
      { impl: "app-management/app-data", type: "action" },
      { impl: "app-management/installation", type: "action" },
    ]);
  });

  test("passes the Developer Console inputs to the app-data action", () => {
    const result = buildAppManagementExtConfig(minimalValidConfig);
    const appData =
      result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.["app-data"];

    expect(appData).toEqual(
      expect.objectContaining({
        annotations: expect.objectContaining({
          "include-ims-credentials": true,
          "require-adobe-auth": true,
        }),
        function: expect.stringContaining("app-data.js"),
        inputs: {
          AIO_CLI_ENV: "$AIO_CLI_ENV",
          AIO_COMMERCE_DEVELOPER_CONSOLE_URL:
            "$AIO_COMMERCE_DEVELOPER_CONSOLE_URL",
        },
      }),
    );
  });

  test("passes the database region to the app-data action when set", () => {
    const result = buildAppManagementExtConfig(minimalValidConfig, {
      dbRegion: "emea",
    });
    const appData =
      result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions?.["app-data"];

    expect(appData?.inputs).toMatchObject({ AIO_DB_REGION: "emea" });
  });
});

describe("buildAdminUiV2ExtConfig", () => {
  test("custom-attribute-only columns require no workers or web source", () => {
    const { adminUi } = configWithCustomAttributeGridColumns;
    expect(collectUniqueRuntimeActions(adminUi)).toEqual([]);
    expect(requiresWebSource(adminUi)).toBe(false);
    expect(
      buildAdminUiV2ExtConfig(configWithCustomAttributeGridColumns).operations,
    ).toEqual({});
  });

  test("wires invoice iframe and worker buttons into the extension manifest", () => {
    const result = buildAdminUiV2ExtConfig(configWithInvoiceViewButtons);
    expect(result.web).toBe("web-src");
    expect(result.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(result.operations?.workerProcess).toEqual([
      { impl: "invoice/send", type: "action" },
    ]);
  });

  test("wires credit memo iframe and worker buttons into the extension manifest", () => {
    const result = buildAdminUiV2ExtConfig(configWithCreditMemoViewButtons);
    expect(result.web).toBe("web-src");
    expect(result.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(result.operations?.workerProcess).toEqual([
      { impl: "creditmemo/refund-offline", type: "action" },
    ]);
  });

  test("wires return iframe and worker buttons into the extension manifest", () => {
    const result = buildAdminUiV2ExtConfig(configWithRmaViewButtons);
    expect(result.web).toBe("web-src");
    expect(result.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(result.operations?.workerProcess).toEqual([
      { impl: "rma/custom-flow", type: "action" },
    ]);
  });

  test("invoice worker-only buttons do not require a web source", () => {
    const worker =
      configWithInvoiceViewButtons.adminUi.invoice.viewButtons.find(
        (button) => button.type === "worker",
      );
    if (!worker) {
      throw new Error("Missing invoice worker fixture");
    }
    const adminUi = { invoice: { viewButtons: [worker] } };
    expect(requiresWebSource(adminUi)).toBe(false);
    expect(collectUniqueRuntimeActions(adminUi)).toEqual(["invoice/send"]);
  });

  test("deduplicates actions shared by invoice and order buttons", () => {
    const worker =
      configWithInvoiceViewButtons.adminUi.invoice.viewButtons.find(
        (button) => button.type === "worker",
      );
    if (!worker) {
      throw new Error("Missing invoice worker fixture");
    }
    expect(
      collectUniqueRuntimeActions({
        invoice: { viewButtons: [worker] },
        order: { viewButtons: [worker] },
      }),
    ).toEqual(["invoice/send"]);
  });

  test("pre-app-build hook uses backend-ui/2", () => {
    const config = buildAdminUiV2ExtConfig(configWithFullAdminUiV2);
    const preBuildHook = config.hooks?.["pre-app-build"] ?? "";
    expect(preBuildHook).toMatch(BACKEND_UI_V2_EXTENSION_MATCHER);
  });

  test("declares one workerProcess entry per unique runtimeAction (3 grids)", () => {
    const config = buildAdminUiV2ExtConfig(configWithAdminUiAllGrids);
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toHaveLength(3);
    expect(workerImpls).toContain("orders/fetch-order-grid-data");
    expect(workerImpls).toContain("products/fetch-product-grid-data");
    expect(workerImpls).toContain("customers/fetch-customer-grid-data");
  });

  test("declares one workerProcess entry for single-grid config", () => {
    const config = buildAdminUiV2ExtConfig(configWithAdminUiSingleGrid);
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toHaveLength(1);
    expect(workerImpls).toContain("orders/fetch-order-grid-data");
  });

  test("deduplicates workerProcess when multiple grids share the same runtimeAction", () => {
    const sharedRuntimeAction = "shared/fetch-grid-data";
    const config = buildAdminUiV2ExtConfig({
      ...minimalValidConfig,
      adminUi: {
        customer: {
          gridColumns: {
            columns: [{ align: "left", id: "k", label: "K", type: "string" }],
            description: "D",
            label: "L",
            runtimeAction: sharedRuntimeAction,
          },
        },
        order: {
          gridColumns: {
            columns: [{ align: "left", id: "k", label: "K", type: "string" }],
            description: "D",
            label: "L",
            runtimeAction: sharedRuntimeAction,
          },
        },
      },
    });
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toHaveLength(1);
    expect(workerImpls).toContain(sharedRuntimeAction);
  });

  test("workerProcess is absent when there are no runtime actions", () => {
    const config = buildAdminUiV2ExtConfig(minimalValidConfig);
    expect(config.operations?.workerProcess).toBeUndefined();
  });

  test("worker view buttons produce workerProcess entries", () => {
    const config = buildAdminUiV2ExtConfig(configWithOrderWorkerTypeButtons);
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toContain("orders/sync-inventory");
  });

  test("view view buttons add operations.view pointing at index.html", () => {
    const config = buildAdminUiV2ExtConfig(configWithOrderViewTypeButtons);
    expect(config.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
  });

  test("native UI replaced pages add the web view operation", () => {
    const config = buildAdminUiV2ExtConfig({
      ...minimalValidConfig,
      adminUi: {
        nativeUi: {
          replacedPages: [
            {
              path: "#/create-order",
              target: "order.create" as const,
              title: "Create Order (App)",
            },
          ],
        },
      },
    });

    expect(config.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(config.web).toBe("web-src");
    expect(config.operations?.workerProcess).toBeUndefined();
  });

  test("worker view buttons do not add operations.view", () => {
    const config = buildAdminUiV2ExtConfig(configWithOrderWorkerTypeButtons);
    expect(config.operations?.view).toBeUndefined();
  });

  test("mixed view buttons produce both workerProcess and view entries", () => {
    const config = buildAdminUiV2ExtConfig(configWithOrderViewButtons);
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(config.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(workerImpls).toContain("orders/sync-inventory");
  });

  test("deduplicates workerProcess when grid column and view button share the same runtimeAction", () => {
    const sharedAction = "orders/shared-action";
    const config = buildAdminUiV2ExtConfig({
      ...minimalValidConfig,
      adminUi: {
        order: {
          gridColumns: {
            columns: [{ align: "left", id: "k", label: "K", type: "string" }],
            description: "D",
            label: "L",
            runtimeAction: sharedAction,
          },
          viewButtons: [
            {
              id: "btn",
              label: "Btn",
              runtimeAction: sharedAction,
              type: "worker",
            },
          ],
        },
      },
    });
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toHaveLength(1);
    expect(workerImpls).toContain(sharedAction);
  });

  test("includes workerProcess entries for worker mass actions", () => {
    const config = buildAdminUiV2ExtConfig(configWithFullAdminUiV2);
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toContain("customers/export-customers");
    expect(workerImpls).toContain("orders/fetch-order-data");
  });

  test("omits view and web when adminUi has only worker mass actions (no view mass actions)", () => {
    const config = buildAdminUiV2ExtConfig(minimalValidConfig);
    expect(config.operations?.view).toBeUndefined();
    expect(config.web).toBeUndefined();
  });

  test("declares web property when adminUi.menu is present", () => {
    const config = buildAdminUiV2ExtConfig(configWithAdminUiMenu);
    expect(config.web).toBe("web-src");
  });

  test("workerProcess is omitted when adminUi has only menu (no grids or worker mass actions)", () => {
    const config = buildAdminUiV2ExtConfig(configWithAdminUiMenu);

    expect(config.operations.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(config.operations?.workerProcess).toBeUndefined();
    expect(config.web).toBe("web-src");
    expect("runtimeManifest" in config).toBe(false);
  });

  test("includes view and web when view mass actions are configured", () => {
    const config = buildAdminUiV2ExtConfig(configWithViewMassActions);
    expect(config.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
    expect(config.web).toBe("web-src");
  });

  test("all worker mass action runtimeActions from multiple entities appear in workerProcess", () => {
    const config = buildAdminUiV2ExtConfig(configWithMultipleWorkerMassActions);
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toHaveLength(2);
    expect(workerImpls).toContain("orders/export-orders");
    expect(workerImpls).toContain("customers/export-customers");
  });

  test("deduplicates workerProcess when a grid runtimeAction matches a worker mass action runtimeAction", () => {
    const sharedAction = "orders/fetch-order-data";
    const config = buildAdminUiV2ExtConfig({
      ...minimalValidConfig,
      adminUi: {
        order: {
          gridColumns: {
            columns: [
              {
                align: "left" as const,
                id: "k",
                label: "K",
                type: "string" as const,
              },
            ],
            description: "D",
            label: "L",
            runtimeAction: sharedAction,
          },
          massActions: [
            {
              id: "fetch",
              label: "Fetch",
              runtimeAction: sharedAction,
              type: "worker" as const,
            },
          ],
        },
      },
    });
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toHaveLength(1);
    expect(workerImpls).toContain(sharedAction);
  });

  test("deduplicates workerProcess entries when the same runtimeAction appears on multiple entities", () => {
    const config = buildAdminUiV2ExtConfig({
      ...minimalValidConfig,
      adminUi: {
        customer: {
          massActions: [
            {
              id: "app::export-c",
              label: "Export",
              runtimeAction: "pkg/export",
              type: "worker",
            },
          ],
        },
        order: {
          massActions: [
            {
              id: "app::export",
              label: "Export",
              runtimeAction: "pkg/export",
              type: "worker",
            },
          ],
        },
      },
    });
    const workerImpls =
      config.operations?.workerProcess?.map((op) => op.impl) ?? [];

    expect(workerImpls).toEqual(
      [{ impl: "pkg/export", type: "action" }].map((e) => e.impl),
    );
  });

  test("declares view operation when adminUi.menu is present", () => {
    const config = buildAdminUiV2ExtConfig(configWithAdminUiMenu);
    expect(config.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
  });

  test("no view operation when adminUi.menu is absent", () => {
    const config = buildAdminUiV2ExtConfig(configWithAdminUiSingleGrid);
    expect(config.operations?.view).toBeUndefined();
  });

  test("view and workerProcess coexist when multiple extension points are configured", () => {
    const config = buildAdminUiV2ExtConfig(configWithFullAdminUiV2);
    expect(config.operations?.workerProcess).toHaveLength(2);
    expect(config.operations?.view).toEqual([
      { impl: "index.html", type: "web" },
    ]);
  });
});

describe("collectUniqueRuntimeActions", () => {
  test("returns empty array for undefined", () => {
    expect(collectUniqueRuntimeActions(undefined)).toEqual([]);
  });

  test("deduplicates runtimeActions across entities", () => {
    const result = collectUniqueRuntimeActions(
      configWithAdminUiAllGrids.adminUi,
    );
    expect(new Set(result).size).toBe(result.length);
  });

  test("collects all runtimeActions from a realistic adminUi config", () => {
    const result = collectUniqueRuntimeActions(
      configWithAdminUiAllGrids.adminUi,
    );
    expect(result).toContain("orders/fetch-order-grid-data");
    expect(result).toContain("products/fetch-product-grid-data");
    expect(result).toContain("customers/fetch-customer-grid-data");
  });

  test("collects runtimeAction from worker view buttons", () => {
    const result = collectUniqueRuntimeActions(
      configWithOrderWorkerTypeButtons.adminUi,
    );
    expect(result).toContain("orders/sync-inventory");
  });

  test("does not collect from view type buttons (no runtimeAction field)", () => {
    const result = collectUniqueRuntimeActions(
      configWithOrderViewTypeButtons.adminUi,
    );
    expect(result).toEqual([]);
  });

  test("collects runtimeActions from invoice, creditMemo, and shipment grid columns", () => {
    const result = collectUniqueRuntimeActions(
      configWithAdminUiInvoiceCreditMemoShipmentGrids.adminUi,
    );
    expect(result).toContain("invoices/fetch-invoice-grid-data");
    expect(result).toContain("credit-memos/fetch-credit-memo-grid-data");
    expect(result).toContain("shipments/fetch-shipment-grid-data");
  });

  test("collects runtimeAction from newsletter grid columns", () => {
    const result = collectUniqueRuntimeActions(
      configWithAdminUiNewsletterGrid.adminUi,
    );
    expect(result).toContain("newsletter/fetch-subscriber-grid-data");
  });
});

describe("requiresWebSource", () => {
  test("returns false for undefined", () => {
    expect(requiresWebSource(undefined)).toBe(false);
  });

  test("returns true when adminUi has a menu", () => {
    expect(requiresWebSource(configWithAdminUiMenu.adminUi)).toBe(true);
  });

  test("returns true when adminUi replaces native UI pages", () => {
    expect(
      requiresWebSource({
        nativeUi: {
          replacedPages: [
            {
              path: "#/create-order",
              target: "order.create",
              title: "Create Order (App)",
            },
          ],
        },
      }),
    ).toBe(true);
  });

  test("returns true for a realistic adminUi config with view type buttons", () => {
    expect(requiresWebSource(configWithOrderViewTypeButtons.adminUi)).toBe(
      true,
    );
  });

  test("returns false for a realistic adminUi config with only worker type buttons", () => {
    expect(requiresWebSource(configWithOrderWorkerTypeButtons.adminUi)).toBe(
      false,
    );
  });

  test("returns false for a grid-only adminUi config", () => {
    expect(requiresWebSource(configWithAdminUiAllGrids.adminUi)).toBe(false);
  });

  test("returns false for a grid-only config on invoice, creditMemo, and shipment", () => {
    expect(
      requiresWebSource(
        configWithAdminUiInvoiceCreditMemoShipmentGrids.adminUi,
      ),
    ).toBe(false);
  });
});

describe("buildBusinessConfigurationExtConfig", () => {
  test("declares LOG_LEVEL at the package level", () => {
    const result = buildBusinessConfigurationExtConfig();
    const appManagementPackage =
      result.runtimeManifest?.packages?.[PACKAGE_NAME];

    expect(appManagementPackage?.inputs).toEqual({
      LOG_LEVEL: "$LOG_LEVEL",
    });
    expect(appManagementPackage?.actions?.config?.inputs).toEqual(
      expect.objectContaining({
        AIO_COMMERCE_CONFIG_ENCRYPTION_KEY:
          "$AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
      }),
    );
    expect(
      appManagementPackage?.actions?.["scope-tree"]?.inputs,
    ).toBeUndefined();
  });

  test("config action is included", () => {
    const result = buildBusinessConfigurationExtConfig();
    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;

    expect(actions?.config).toBeDefined();
  });

  test("scope-tree action is included", () => {
    const result = buildBusinessConfigurationExtConfig();
    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;

    expect(actions?.["scope-tree"]).toBeDefined();
  });

  test("pre-app-build hook uses configuration/1", () => {
    const result = buildBusinessConfigurationExtConfig();
    const preBuildHook = result.hooks?.["pre-app-build"] ?? "";

    expect(preBuildHook).toMatch(CONFIGURATION_EXTENSION_MATCHER);
  });

  test("all actions are web:yes", () => {
    const result = buildBusinessConfigurationExtConfig();
    const actions = result.runtimeManifest?.packages?.[PACKAGE_NAME]?.actions;

    for (const action of Object.values(actions ?? {})) {
      expect(action.web).toBe("yes");
    }
  });

  test("declares workerProcess operations for each runtime action", () => {
    const result = buildBusinessConfigurationExtConfig();
    const workerImpls =
      result.operations?.workerProcess?.map((worker) => worker) ?? [];

    expect(workerImpls).toEqual([
      { impl: "app-management/config", type: "action" },
      { impl: "app-management/scope-tree", type: "action" },
    ]);
  });
});

describe("getRuntimeActions", () => {
  test("returns an empty list when the app-management package has no actions", () => {
    expect(getRuntimeActions({}, "app-management")).toEqual([]);
  });
});
