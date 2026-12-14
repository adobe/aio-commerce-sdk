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

import { afterEach, describe, expect, test, vi } from "vitest";

import {
  COMMERCE_PROVIDER_TYPE,
  EXTERNAL_PROVIDER_TYPE,
  generateInstanceId,
  getCommerceEventingConfigurationUpdateParams,
  getCommerceEventingExistingData,
  getIoEventCode,
  getIoEventsExistingData,
  getNamespacedEvent,
  getProviderWorkspaceId,
  makeWorkspaceConfig,
  sanitizeEventingIdentifier,
} from "#management/domains/events/utils";
import { createMockMetadata } from "#test/fixtures/config";
import {
  createMockCommerceEventProvider,
  createMockCommerceEventSubscription,
  createMockCommerceEventsClient,
  createMockEventingInstallationContext,
  createMockExistingCommerceEventingData,
  createMockIoEventMetadataHalModel,
  createMockIoEventProviderHalModel,
  createMockIoEventRegistrationHalModel,
  createMockIoEventsClient,
  createMockProvider,
  createMockUpdateEventingConfigurationParams,
} from "#test/fixtures/eventing";

import type {
  IoEventProviderManyResponse,
  IoEventRegistrationManyResponse,
} from "@adobe/aio-commerce-lib-events/io-events";

const TEST_WORKSPACE_ID = "4567890123456789";
const TEST_NAMESPACE = "test-namespace";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("generateInstanceId", () => {
  test.each([
    [
      "should produce a lowercase instance ID from metadata id, provider key, and workspace id",
      "MyApp-Test",
      createMockProvider("Some Label", "my-provider"),
      `myapp-test-my-provider-${TEST_WORKSPACE_ID}`,
    ],
    [
      "should slugify and lowercase the provider label when key is absent",
      "MyApp-MyApp",
      createMockProvider("Order Notifier"),
      `myapp-myapp-order-notifier-${TEST_WORKSPACE_ID}`,
    ],
    [
      "should lowercase an already-lowercase metadata id",
      "my-app",
      createMockProvider("label", "key"),
      `my-app-key-${TEST_WORKSPACE_ID}`,
    ],
    [
      "should normalize mixed-case metadata id to lowercase",
      "MyMixedApp",
      createMockProvider("Commerce Provider", "commerce"),
      `mymixedapp-commerce-${TEST_WORKSPACE_ID}`,
    ],
  ] as const)("%s", (_desc, id, provider, expected) => {
    expect(
      generateInstanceId(createMockMetadata(id), provider, TEST_WORKSPACE_ID),
    ).toBe(expected);
  });

  test("should truncate metadata id to 100 characters before the provider segment", () => {
    const longId = "a".repeat(250);
    const expectedPrefix = "a".repeat(100);
    const provider = createMockProvider("x", "p");
    expect(
      generateInstanceId(
        createMockMetadata(longId),
        provider,
        TEST_WORKSPACE_ID,
      ),
    ).toBe(`${expectedPrefix}-p-${TEST_WORKSPACE_ID}`);
  });

  test("should produce different instance IDs for the same app and provider when workspace differs", () => {
    const metadata = createMockMetadata("my-app");
    const provider = createMockProvider("x", "same-key");
    expect(generateInstanceId(metadata, provider, "workspace-a")).not.toBe(
      generateInstanceId(metadata, provider, "workspace-b"),
    );
  });
});

describe("getNamespacedEvent", () => {
  test.each([
    [
      "should join id and event name with a dot",
      "myapp",
      "observer.order_placed",
      "myapp.observer.order_placed",
    ],
    [
      "should lowercase the result when id contains uppercase",
      "MyApp",
      "observer.order_placed",
      "myapp.observer.order_placed",
    ],
    [
      "should lowercase the result when event name contains uppercase",
      "myapp",
      "Observer.Order_Placed",
      "myapp.observer.order_placed",
    ],
    [
      "should lowercase both parts when both contain uppercase",
      "MyApp",
      "Observer.OrderPlaced",
      "myapp.observer.orderplaced",
    ],
    [
      "should replace hyphens in id with underscores",
      "my-app",
      "observer.order_placed",
      "my_app.observer.order_placed",
    ],
    [
      "should replace all non-alphanumeric/underscore characters in id with underscores",
      "purchase-approval",
      "plugin.magento.sales.api.order_management.place",
      "purchase_approval.plugin.magento.sales.api.order_management.place",
    ],
    [
      "should preserve an underscore for each UTF-16 code unit in Unicode identifiers",
      "my\u{1F600}app",
      "observer.order_placed",
      "my__app.observer.order_placed",
    ],
  ])("%s", (_desc, id, name, expected) => {
    expect(getNamespacedEvent(createMockMetadata(id), name)).toBe(expected);
  });
});

describe("getIoEventCode", () => {
  test("should prefix with com.adobe.commerce. for Commerce provider type", () => {
    const eventName = "my-app.observer.order_placed";
    expect(getIoEventCode(eventName, COMMERCE_PROVIDER_TYPE)).toBe(
      `com.adobe.commerce.${eventName}`,
    );
  });

  test("should return the name unchanged for external provider type", () => {
    const eventName = "my-app.webhook.received";
    expect(getIoEventCode(eventName, EXTERNAL_PROVIDER_TYPE)).toBe(eventName);
  });

  test("should produce a fully lowercase event code when combined with a normalized namespaced event", () => {
    const metadata = createMockMetadata("MyApp");
    const namespacedEvent = getNamespacedEvent(
      metadata,
      "Observer.OrderPlaced",
    );

    expect(getIoEventCode(namespacedEvent, COMMERCE_PROVIDER_TYPE)).toBe(
      "com.adobe.commerce.myapp.observer.orderplaced",
    );
  });
});

describe("workspace configuration", () => {
  test("makeWorkspaceConfig builds Commerce Eventing workspace configuration from the installation context", () => {
    vi.stubEnv("__OW_NAMESPACE", TEST_NAMESPACE);

    const context = createMockEventingInstallationContext({
      params: {
        AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS: ["secret-1", "secret-2"],
        AIO_COMMERCE_AUTH_IMS_SCOPES: [" scope-a ", "scope-b "],
      },
    });

    expect(makeWorkspaceConfig(context)).toEqual({
      project: {
        id: expect.any(String),
        name: expect.any(String),
        org: {
          id: expect.any(String),
          ims_org_id: expect.any(String),
          name: expect.any(String),
        },
        title: expect.any(String),
        workspace: {
          action_url: "https://test-namespace.adobeioruntime.net",
          app_url: "https://test-namespace.adobeio-static.net",
          details: {
            credentials: [
              {
                id: "000000",
                integration_type: "oauth_server_to_server",
                name: expect.any(String),
                oauth_server_to_server: {
                  client_id: expect.any(String),
                  client_secrets: ["secret-1", "secret-2"],
                  scopes: ["scope-a", "scope-b"],
                  technical_account_email: expect.any(String),
                  technical_account_id: expect.any(String),
                },
              },
            ],
          },
          id: expect.any(String),
          name: expect.any(String),
          title: expect.any(String),
        },
      },
    });
  });

  test("makeWorkspaceConfig defaults technical_account_email/technical_account_id to a namespace-derived value when no technical account is resolved", () => {
    vi.stubEnv("__OW_NAMESPACE", TEST_NAMESPACE);

    const context = createMockEventingInstallationContext({
      params: {
        AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS: ["secret-1", "secret-2"],
        AIO_COMMERCE_AUTH_IMS_SCOPES: [" scope-a ", "scope-b "],
        AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL: undefined,
        AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID: undefined,
      },
    });

    const config = makeWorkspaceConfig(context);
    const oauthServerToServer =
      config.project.workspace.details.credentials[0].oauth_server_to_server;

    expect(oauthServerToServer).toEqual({
      client_id: expect.any(String),
      client_secrets: ["secret-1", "secret-2"],
      scopes: ["scope-a", "scope-b"],
      technical_account_email: `${TEST_NAMESPACE}@techacct.adobe.com`,
      technical_account_id: `${TEST_NAMESPACE}@techacct.adobe.com`,
    });
  });

  test("makeWorkspaceConfig throws when runtime action inputs resolve to Integration auth instead of IMS auth", () => {
    const baseContext = createMockEventingInstallationContext();
    const context: typeof baseContext = {
      ...baseContext,

      params: {
        AIO_COMMERCE_AUTH_INTEGRATION_ACCESS_TOKEN: "access-token",
        AIO_COMMERCE_AUTH_INTEGRATION_ACCESS_TOKEN_SECRET:
          "access-token-secret",
        AIO_COMMERCE_AUTH_INTEGRATION_CONSUMER_KEY: "consumer-key",
        AIO_COMMERCE_AUTH_INTEGRATION_CONSUMER_SECRET: "consumer-secret",
      },
    };

    expect(() => makeWorkspaceConfig(context)).toThrow();
  });
});

describe("sanitizeEventingIdentifier", () => {
  test("preserves underscores, converts spaces to underscores, lowercases, and strips the rest", () => {
    expect(sanitizeEventingIdentifier("Test_Org! #42")).toBe("test_org_42");
  });
});

describe("getCommerceEventingConfigurationUpdateParams", () => {
  test("returns null when the default provider and workspace are already configured", () => {
    expect(
      getCommerceEventingConfigurationUpdateParams(
        createMockUpdateEventingConfigurationParams(),
        createMockExistingCommerceEventingData({
          isDefaultProviderConfigured: true,
          isDefaultWorkspaceConfigurationEmpty: false,
        }),
      ),
    ).toBeNull();
  });

  test("returns only enabled and workspace configuration when the provider exists but workspace is empty", () => {
    const initialParams = createMockUpdateEventingConfigurationParams();
    expect(
      getCommerceEventingConfigurationUpdateParams(
        initialParams,
        createMockExistingCommerceEventingData({
          isDefaultProviderConfigured: true,
          isDefaultWorkspaceConfigurationEmpty: true,
        }),
      ),
    ).toEqual({
      enabled: true,
      workspace_configuration: initialParams.workspace_configuration,
    });
  });

  test("returns the full default-provider payload when the default provider is not configured", () => {
    const initialParams = createMockUpdateEventingConfigurationParams();
    expect(
      getCommerceEventingConfigurationUpdateParams(
        initialParams,
        createMockExistingCommerceEventingData({
          isDefaultProviderConfigured: false,
          isDefaultWorkspaceConfigurationEmpty: true,
        }),
      ),
    ).toEqual(initialParams);
  });

  test("throws when workspace configuration is required but missing", () => {
    expect(() =>
      getCommerceEventingConfigurationUpdateParams(
        {
          enabled: true,
        },
        createMockExistingCommerceEventingData({
          isDefaultProviderConfigured: true,
          isDefaultWorkspaceConfigurationEmpty: true,
        }),
      ),
    ).toThrow();
  });
});

describe("getProviderWorkspaceId", () => {
  // The I/O Events API sends every link as an absolute URL (measured on stage).
  const STAGE_LINK =
    "https://api-stage.adobe.io/events/271530/4566206088344952457/4566206088344977280/providers/33be8204-9a97-47bb-b0d7-58703f72e67e";

  test("reads the workspace from the absolute rel:update link of the API", () => {
    expect(
      getProviderWorkspaceId({
        "rel:eventmetadata": {
          href: "https://api-stage.adobe.io/events/providers/33be8204-9a97-47bb-b0d7-58703f72e67e/eventmetadata",
        },
        "rel:update": { href: STAGE_LINK },
        self: {
          href: "https://api-stage.adobe.io/events/providers/33be8204-9a97-47bb-b0d7-58703f72e67e",
        },
      }),
    ).toBe("4566206088344977280");
  });

  test("reads the workspace from the link of another host", () => {
    expect(
      getProviderWorkspaceId({
        "rel:update": {
          href: STAGE_LINK.replace("api-stage.adobe.io", "api.adobe.io"),
        },
      }),
    ).toBe("4566206088344977280");
  });

  test("reads the workspace from a relative rel:update link", () => {
    expect(
      getProviderWorkspaceId({
        "rel:update": {
          href: "/events/271530/4566206088344866031/456/providers/abc",
        },
      }),
    ).toBe("456");
  });

  test("is null without a rel:update link", () => {
    expect(
      getProviderWorkspaceId({ self: { href: "/providers/1" } }),
    ).toBeNull();
    expect(getProviderWorkspaceId({})).toBeNull();
    expect(getProviderWorkspaceId(undefined)).toBeNull();
  });

  test.each([
    [
      "a link without the providers path",
      "https://api-stage.adobe.io/events/1/2/3",
    ],
    ["a self link", "https://api-stage.adobe.io/events/providers/abc"],
    ["a path with too few segments", "/events/1/2/providers/abc"],
    ["a path with an empty segment", "/events/1//3/providers/abc"],
    ["a path that does not start with /events", "/x/events/1/2/3/providers/a"],
    [
      "a path under another prefix on an absolute link",
      "https://api-stage.adobe.io/x/events/1/2/3/providers/a",
    ],
    [
      "a path inside the query string",
      "https://api-stage.adobe.io?next=/events/1/2/3/providers/a",
    ],
    [
      "a path inside the fragment",
      "https://api-stage.adobe.io#/events/1/2/3/providers/a",
    ],
    ["an empty link", ""],
    ["a malformed link", "http://"],
  ])("is null for %s", (_, href) => {
    expect(getProviderWorkspaceId({ "rel:update": { href } })).toBeNull();
  });

  test("is null for a link whose href is not a string", () => {
    expect(
      getProviderWorkspaceId({
        "rel:update": { href: 42 as unknown as string },
      }),
    ).toBeNull();
    expect(
      getProviderWorkspaceId({
        "rel:update": { href: null as unknown as string },
      }),
    ).toBeNull();
    expect(
      getProviderWorkspaceId({ "rel:update": {} as { href: string } }),
    ).toBeNull();
  });
});

describe("existing data normalization", () => {
  test("getIoEventsExistingData normalizes HAL providers and registrations", async () => {
    const ioProviderWithMetadata = createMockIoEventProviderHalModel({
      _embedded: {
        eventmetadata: [
          createMockIoEventMetadataHalModel({
            _embedded: {
              sample_event: {
                _links: { self: { href: "/samples/1" } },
                format: "application/json",
                sample_payload: '{"hello":"world"}',
              },
            },
            event_code: "code-1",
            label: "Code One",
          }),
          createMockIoEventMetadataHalModel({
            _links: { self: { href: "/metadata/2" } },
            event_code: "code-2",
            label: "Code Two",
          }),
        ],
      },
      id: "provider-1",
      instance_id: "instance-1",
      label: "Provider One",
    });

    const ioProviderWithoutMetadata = createMockIoEventProviderHalModel({
      _embedded: undefined,
      _links: { self: { href: "/providers/2" } },
      id: "provider-2",
      instance_id: "instance-2",
      label: "Provider Two",
    });

    const registration = createMockIoEventRegistrationHalModel({
      id: "registration-1",
      name: "Registration One",
    });

    const context = createMockEventingInstallationContext({
      ioEventsClient: createMockIoEventsClient({
        getAllEventProviders: vi.fn(
          async () =>
            ({
              _embedded: {
                providers: [ioProviderWithMetadata, ioProviderWithoutMetadata],
              },
              _links: { self: { href: "/providers" } },
            }) satisfies IoEventProviderManyResponse,
        ),

        getAllRegistrations: vi.fn(
          async () =>
            ({
              _embedded: {
                registrations: [registration],
              },
              _links: { self: { href: "/registrations" } },
            }) satisfies IoEventRegistrationManyResponse,
        ),
      }),
    });

    await expect(getIoEventsExistingData(context)).resolves.toEqual({
      providersWithMetadata: [
        {
          description: "A test provider",
          event_delivery_format: "cloud_events_v1",
          id: "provider-1",
          instance_id: "instance-1",
          label: "Provider One",
          metadata: [
            {
              description: "Test metadata",
              event_code: "code-1",
              label: "Code One",
              sample: {
                _links: { self: { href: "/samples/1" } },
                format: "application/json",
                sample_payload: '{"hello":"world"}',
              },
            },
            {
              description: "Test metadata",
              event_code: "code-2",
              label: "Code Two",
              sample: null,
            },
          ],
          provider_metadata: "dx_commerce_events",
          publisher: "adobe",
          source: "magento",
          workspaceId: null,
        },
        {
          description: "A test provider",
          event_delivery_format: "cloud_events_v1",
          id: "provider-2",
          instance_id: "instance-2",
          label: "Provider Two",
          metadata: [],
          provider_metadata: "dx_commerce_events",
          publisher: "adobe",
          source: "magento",
          workspaceId: null,
        },
      ],
      registrations: [
        {
          client_id: "test-client-id",
          delivery_type: "webhook",
          events_of_interest: [],
          id: "registration-1",
          integration_status: "enabled",
          name: "Registration One",
          registration_id: "registration-id-1",
          status: "enabled",
          type: "workspace",
        },
      ],
    });
  });

  test("getCommerceEventingExistingData reports no default provider when all providers have an id", async () => {
    const existingProvider = createMockCommerceEventProvider({
      id: "provider-1",
      label: "Existing Provider",
      provider_id: "provider-1",
    });

    const context = createMockEventingInstallationContext({
      commerceEventsClient: createMockCommerceEventsClient({
        getAllEventProviders: vi.fn(async () => [existingProvider]),
        getAllEventSubscriptions: vi.fn(async () => []),
      }),
    });

    await expect(
      getCommerceEventingExistingData(context),
    ).resolves.toStrictEqual({
      isDefaultProviderConfigured: false,
      isDefaultWorkspaceConfigurationEmpty: true,
      providers: [existingProvider],
      subscriptions: new Map(),
    });
  });

  test("getCommerceEventingExistingData detects configured workspace when default provider has a non-empty configuration", async () => {
    const { id: _, ...defaultProvider } = createMockCommerceEventProvider({
      id: "default-provider",
      instance_id: "default-instance-id",
      label: "Default Provider",
      provider_id: "default-provider-id",
      workspace_configuration: '{"project":{}}',
    });

    const context = createMockEventingInstallationContext({
      commerceEventsClient: createMockCommerceEventsClient({
        getAllEventProviders: vi.fn(async () => [defaultProvider]),
        getAllEventSubscriptions: vi.fn(async () => []),
      }),
    });

    await expect(
      getCommerceEventingExistingData(context),
    ).resolves.toStrictEqual({
      isDefaultProviderConfigured: true,
      isDefaultWorkspaceConfigurationEmpty: false,
      providers: [defaultProvider],
      subscriptions: new Map(),
    });
  });

  test("getCommerceEventingExistingData detects empty default workspace configuration and provider and maps subscriptions by name", async () => {
    const { id: _, ...defaultProvider } = createMockCommerceEventProvider({
      id: "default-provider",
      instance_id: "default-instance-id",
      label: "Default Provider",
      provider_id: "default-provider-id",
      workspace_configuration: "   ",
    });

    const existingProvider = createMockCommerceEventProvider({
      id: "provider-1",
      label: "Existing Provider",
      provider_id: "provider-1",
    });

    const subscription = createMockCommerceEventSubscription({
      name: "my-app.observer.order_placed",
      provider_id: "provider-1",
    });

    const context = createMockEventingInstallationContext({
      commerceEventsClient: createMockCommerceEventsClient({
        getAllEventProviders: vi.fn(async () => [
          defaultProvider,
          existingProvider,
        ]),
        getAllEventSubscriptions: vi.fn(async () => [subscription]),
      }),
    });

    await expect(
      getCommerceEventingExistingData(context),
    ).resolves.toStrictEqual({
      isDefaultProviderConfigured: true,
      isDefaultWorkspaceConfigurationEmpty: true,
      providers: [defaultProvider, existingProvider],
      subscriptions: new Map([[subscription.name, subscription]]),
    });
  });
});

describe("stored events data", () => {
  async function importUtilsWithConfigMocks() {
    vi.resetModules();

    const configMocks = {
      getSystemConfigByKey: vi.fn(),
      setSystemConfigByKey: vi.fn().mockResolvedValue(undefined),
    };

    vi.doMock("@adobe/aio-commerce-lib-config", async () => {
      const actual = await vi.importActual<
        typeof import("@adobe/aio-commerce-lib-config")
      >("@adobe/aio-commerce-lib-config");
      return { ...actual, ...configMocks };
    });

    const utilsModule = await import("#management/domains/events/utils");

    return {
      configMocks,
      pruneStoredEventProviders: utilsModule.pruneStoredEventProviders,
      storeEventProviders: utilsModule.storeEventProviders,
    };
  }

  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.doUnmock("@adobe/aio-commerce-lib-config");
  });

  test("does nothing when given no provider keys", async () => {
    const { pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    await pruneStoredEventProviders([]);

    expect(configMocks.getSystemConfigByKey).not.toHaveBeenCalled();
    expect(configMocks.setSystemConfigByKey).not.toHaveBeenCalled();
  });

  test("does nothing when there is no stored data", async () => {
    const { pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    configMocks.getSystemConfigByKey.mockResolvedValue(null);

    await pruneStoredEventProviders(["order-events-provider"]);

    expect(configMocks.setSystemConfigByKey).not.toHaveBeenCalled();
  });

  test("does nothing when none of the given keys have a stored entry", async () => {
    const { pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    configMocks.getSystemConfigByKey.mockResolvedValue({
      providers: {
        "other-provider": { events: {}, id: "other-uuid" },
      },
    });

    await pruneStoredEventProviders(["order-events-provider"]);

    expect(configMocks.setSystemConfigByKey).not.toHaveBeenCalled();
  });

  test("removes matching provider entries and preserves unrelated ones", async () => {
    const { pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    configMocks.getSystemConfigByKey.mockResolvedValue({
      providers: {
        "keep-me": { events: {}, id: "keep-uuid" },
        "order-events-provider": { events: {}, id: "stale-uuid" },
      },
    });

    await pruneStoredEventProviders(["order-events-provider"]);

    expect(configMocks.setSystemConfigByKey).toHaveBeenCalledWith("events", {
      providers: {
        "keep-me": { events: {}, id: "keep-uuid" },
      },
    });
  });

  test("removes multiple matching keys in a single call, ignoring keys with no entry", async () => {
    const { pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    configMocks.getSystemConfigByKey.mockResolvedValue({
      providers: {
        "keep-me": { events: {}, id: "keep-uuid" },
        "provider-a": { events: {}, id: "uuid-a" },
        "provider-b": { events: {}, id: "uuid-b" },
      },
    });

    await pruneStoredEventProviders([
      "provider-a",
      "provider-b",
      "never-stored",
    ]);

    expect(configMocks.setSystemConfigByKey).toHaveBeenCalledWith("events", {
      providers: {
        "keep-me": { events: {}, id: "keep-uuid" },
      },
    });
  });

  test("deletes the entire system config entry when removing the last remaining provider", async () => {
    const { pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    configMocks.getSystemConfigByKey.mockResolvedValue({
      providers: {
        "order-events-provider": { events: {}, id: "stale-uuid" },
      },
    });

    await pruneStoredEventProviders(["order-events-provider"]);

    expect(configMocks.setSystemConfigByKey).toHaveBeenCalledWith(
      "events",
      null,
    );
  });

  test("stores providers over the stored entries with the same key", async () => {
    const { storeEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    configMocks.getSystemConfigByKey.mockResolvedValue({
      providers: {
        kept: { events: {}, id: "io-kept" },
        orders: { events: {}, id: "io-old" },
      },
    });

    await storeEventProviders({ orders: { events: {}, id: "io-orders" } });

    expect(configMocks.setSystemConfigByKey).toHaveBeenCalledWith("events", {
      providers: {
        kept: { events: {}, id: "io-kept" },
        orders: { events: {}, id: "io-orders" },
      },
    });
  });

  test("keeps both updates when Commerce and external providers are stored at the same time", async () => {
    const { storeEventProviders, pruneStoredEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    let stored: unknown = {
      providers: { old: { events: {}, id: "io-old" } },
    };
    configMocks.getSystemConfigByKey.mockImplementation(async () => {
      const read = stored;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return read;
    });
    configMocks.setSystemConfigByKey.mockImplementation(async (_, value) => {
      stored = value;
    });

    await Promise.all([
      storeEventProviders({ commerce: { events: {}, id: "io-commerce" } }),
      storeEventProviders({ external: { events: {}, id: "io-external" } }),
      pruneStoredEventProviders(["old"]),
    ]);

    expect(stored).toEqual({
      providers: {
        commerce: { events: {}, id: "io-commerce" },
        external: { events: {}, id: "io-external" },
      },
    });
  });

  test("stores nothing when given no providers", async () => {
    const { storeEventProviders, configMocks } =
      await importUtilsWithConfigMocks();

    await storeEventProviders({});

    expect(configMocks.getSystemConfigByKey).not.toHaveBeenCalled();
    expect(configMocks.setSystemConfigByKey).not.toHaveBeenCalled();
  });
});
