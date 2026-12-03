# `@adobe/aio-commerce-lib-config` Documentation

## Overview

The `@adobe/aio-commerce-lib-config` library provides:

- **Configuration Management**: Read and write configuration values across hierarchical scopes
- **Scope Trees**: Support for Adobe Commerce and external system scope hierarchies
- **Inheritance Model**: Automatic configuration inheritance from parent scopes
- **Schema Validation**: Validate configuration schemas with in-memory schema storage
- **Persistent Storage**: Uses `@adobe/aio-lib-state` and `@adobe/aio-lib-files` for configuration data caching and storage
- **Business Configuration Audit**: Read-only records of changed fields and supplied actor metadata, with sensitive values redacted

## Reference

See the [API Reference](./api-reference/README.md) for a full list of classes, interfaces, and functions exported by the library.

## How to use

### Business configuration audit

`setConfiguration` records changed fields, their non-sensitive before/after values, and optional `metadata.actor` (`userId` and `source`). Use `getAuditLog(selector?, filters?)` to query by scope selector, actor, date, and pagination. Fields declared as `type: "password"` and unknown-schema values are redacted. Sensitivity is not inferred from field names.

Audit queries are read-only and cannot restore historical settings. Live configuration and audit use separate writes; an audit failure can be reported after live values have changed.

See [Business configuration audit](./audit.md) for attribution, redaction, and persistence limits.

### Setup

Install the package:

```bash
npm install @adobe/aio-commerce-lib-config
```

### Using the Library

The library uses a function-based API. Import the functions you need and call them directly. Most functions use sensible defaults, so you typically don't need to pass configuration options unless you need custom behavior.

#### Basic Import Pattern

```typescript
import {
  getConfiguration,
  getConfigurationByKey,
  getConfigSchema,
  getScopeTree,
  setConfiguration,
  setCustomScopeTree,
  syncCommerceScopes,
  unsyncCommerceScopes,
  byScopeId,
  byCode,
  byCodeAndLevel,
  initialize,
} from "@adobe/aio-commerce-lib-config";
```

### Initialization

> [!WARNING]
>
> You must initialize the library with your configuration schema before using any configuration functions. Calling configuration functions without initialization will throw an error.

The schema is stored in memory only (not persisted) and must be provided on each application startup.

```typescript
import { initialize } from "@adobe/aio-commerce-lib-config";
import yourSchema from "path/to/config-schema.json" with { type: "json" };

// Required: Initialize with your schema
await initialize({
  schema: yourSchema,
});

// Now you can use configuration functions
const config = await getConfiguration(byCodeAndLevel("global", "global"));
```

When you don't initialize the library with at least your `schema`, configuration functions like `getConfiguration()` and `getConfigurationByKey()` will throw an error:

```
Error: Schema not initialized. Call `initialize({ schema })` before using configuration functions.
```

#### Initializing with a Dynamic Schema

If your schema contains `dynamicList` fields (see [Dynamic List Field](#dynamic-list-field-runtime-resolved-options)), pass `params` alongside `schema` and `initialize` will resolve the factories for you. The call becomes async and the result includes the fully resolved schema:

```typescript
import { initialize } from "@adobe/aio-commerce-lib-config";

const { configSchema } = await initialize({
  schema: yourSchema,
  params,
});

// `configSchema` is the resolved schema (all `dynamicList` fields replaced by static `list` fields).
```

This is equivalent to calling `resolveBusinessConfigSchema(schema, params)` and then `initialize({ schema: resolved })`, just in one step. When `params` is omitted and the schema contains any `dynamicList` field, `initialize` throws.

#### Configuring the State Region

By default, the library automatically selects the optimal `aio-lib-state` region based on the OpenWhisk region (`__OW_REGION`) where your action is running. You can override this with `libStateOptions.region`:

```typescript
await initialize({
  schema: yourSchema,
  libStateOptions: {
    region: "emea", // "amer" | "emea" | "apac" | "aus"
  },
});
```

If `libStateOptions` is omitted (or `region` is not set), the region is automatically resolved from `process.env.__OW_REGION` using the following mapping:

| `__OW_REGION`    | Resolved region |
| ---------------- | --------------- |
| `us-east-1`      | `amer`          |
| `eu-west-1`      | `emea`          |
| `ap-northeast-1` | `apac`          |
| `ap-southeast-2` | `aus`           |
| unset / unknown  | `amer`          |

### Working with Scope Trees

Retrieve and manage scope hierarchies to organize your configuration values. Use cached scope data for better performance, or force a refresh when you need the latest data from Adobe Commerce. For external systems, define custom scope hierarchies that match your application's organizational structure.

```typescript
import {
  getScopeTree,
  syncCommerceScopes,
  unsyncCommerceScopes,
  setCustomScopeTree,
} from "@adobe/aio-commerce-lib-config";
import { resolveCommerceHttpClientParams } from "@adobe/aio-commerce-sdk/api";

// Get cached scope tree
const result = await getScopeTree();
console.log(result.scopeTree);
console.log("Using cached data:", result.isCachedData);

// Force refresh from Commerce API (requires commerce config)
const commerceConfig = resolveCommerceHttpClientParams(params);
const freshResult = await getScopeTree(
  {
    refreshData: true,
    commerceConfig,
  },
  { cacheTimeout: 600 }, // 10 minutes
);

console.log("Using fresh data:", !freshResult.isCachedData);

// Sync Commerce scopes explicitly (requires commerce config)
const syncResult = await syncCommerceScopes(commerceConfig, {
  cacheTimeout: 600, // 10 minutes
});
console.log("Synced:", syncResult.synced);

// Set custom scope tree for external systems
await setCustomScopeTree({
  scopes: [
    {
      code: "external_system_master",
      label: "External System Master",
      level: "external_level1",
      is_editable: true,
      is_final: false,
      children: [
        {
          code: "external_subsystem",
          label: "External Subsystem",
          level: "external_level2",
          is_editable: true,
          is_final: false,
        },
      ],
    },
  ],
});

// Remove Commerce scopes from the persisted scope tree
const { unsynced } = await unsyncCommerceScopes();
if (unsynced) {
  console.log("Commerce scopes removed successfully");
} else {
  console.log("No Commerce scopes were found to remove");
}
```

### Managing Configuration

Read and write configuration values at any scope level in your hierarchy. Configuration values automatically inherit from parent scopes when not explicitly set, following the inheritance model. Use `getConfigurationByKey` when you need a single value, or `getConfiguration` to retrieve all configuration values for a scope.

```typescript
import {
  getConfiguration,
  getConfigurationByKey,
  getConfigSchema,
  setConfiguration,
  byScopeId,
  byCode,
  byCodeAndLevel,
  byWebsiteId,
  byStoreId,
  byStoreViewId,
} from "@adobe/aio-commerce-lib-config";

// Get configuration by scope ID
const config1 = await getConfiguration(byScopeId("scope-id-123"));

// Get configuration by scope code (uses default level base)
const config2 = await getConfiguration(byCode("us-east"));

// Get configuration by scope code and level
const config3 = await getConfiguration(byCodeAndLevel("us-west", "store"));
console.log(config3.config);

// Get configuration by the Commerce API ID of a system scope.
// Each helper hard-codes its level so the same numeric ID can address
// a website, store, or store view unambiguously.
const websiteCfg = await getConfiguration(byWebsiteId(1));
const storeCfg = await getConfiguration(byStoreId(1));
const storeViewCfg = await getConfiguration(byStoreViewId(1));

// Get a specific configuration value by key
const {
  config: { value },
} = await getConfigurationByKey(
  "paymentMethod",
  byCodeAndLevel("us-west", "store"),
);
console.log(value);

// Set configuration for a scope
await setConfiguration(
  {
    config: [
      { name: "paymentMethod", value: "credit_card" },
      { name: "currency", value: "USD" },
    ],
  },
  byCodeAndLevel("us-west", "store"),
);

// Get the configuration schema
const schema = await getConfigSchema();
console.log(schema); // Array of field definitions
```

#### Required configuration values

Use the optional `requiredFor` array to mark a field as required. Leave it out if the field is optional.

```typescript
const schema = [
  { name: "apiKey", type: "password", requiredFor: ["save", "installation"] },
  { name: "enabled", type: "boolean", requiredFor: ["save"], default: false },
];
```

A required field must have a value. An empty string (`""`) or an empty list (`[]`) counts as no value. For boolean fields, both `true` and `false` count as values. The property works as a list accepting the following values:

- `"save"`: the field cannot be saved without a value. This is checked only when the field is part of the update. Saving an empty value is rejected, even if a parent scope has a value. Passing `null` clears the value at that scope; this is allowed only if the field still gets a value from a parent scope or its default. If the check fails, `CommerceSdkValidationError` is thrown and nothing is saved.
- `"installation"` / `"upgrade"`: used by App Management in `@adobe/aio-commerce-lib-app`. The app cannot be installed or upgraded until the field has a value in the **global** scope. The field's default counts. Values set only on other scopes do not count. This library does not run these checks by itself.

To run these checks yourself, initialize the library with the schema filtered for the current environment. Then call `filterConfigurationFields` with a predicate. The predicate gets each field and its effective value, including inherited values and defaults; password values stay encrypted. Values are read from the global scope unless you pass a scope selector as the second argument. Use `isNonEmptyConfigurationValue` to tell whether a value is set.

```typescript
const missing = await filterConfigurationFields(
  (field, value) =>
    (field.requiredFor?.includes("installation") ?? false) &&
    !isNonEmptyConfigurationValue(value),
);

// Same check against a website's effective values
const missingForWebsite = await filterConfigurationFields(
  (_field, value) => !isNonEmptyConfigurationValue(value),
  byCodeAndLevel("base", "website"),
);
```

### Using Configuration in Runtime Actions

This example demonstrates a typical use case: retrieving scope-specific configuration values within a runtime action. The action receives scope information (store code and level) from the incoming request parameters and uses it to fetch the appropriate configuration values. This pattern ensures that each request is processed with the correct settings for that particular scope.

```javascript
// actions/process-order/index.js
import {
  initialize,
  getConfigurationByKey,
  byCodeAndLevel,
} from "@adobe/aio-commerce-lib-config";
import schema from "./config-schema.json" with { type: "json" };

async function main(params) {
  try {
    await initialize({ schema });

    // Get configuration for the current scope
    const storeCode = params.store_code || "default";
    const storeLevel = params.store_level || "store_view";

    // Get specific configuration values
    const {
      config: { value: paymentMethod },
    } = await getConfigurationByKey(
      "paymentMethod",
      byCodeAndLevel(storeCode, storeLevel),
    );

    const {
      config: { value: currency },
    } = await getConfigurationByKey(
      "currency",
      byCodeAndLevel(storeCode, storeLevel),
    );

    // Use configuration in your business logic
    console.log(`Processing order with ${paymentMethod} in ${currency}`);
    return {
      statusCode: 200,
      body: { success: true },
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      body: { error: error.message },
    };
  }
}

exports.main = main;
```

### Configuration Inheritance

Configuration values are resolved in this order (first match wins):

1. **Target Scope** - Value set directly on the requested scope
2. **Parent Scopes** - Walking up the hierarchy (e.g., `store_view` → `store` → `website`)
3. **Global Scope** - Application-wide default

Each configuration value includes an `origin` field showing where it was resolved from:

```typescript
{
  name: "currency",
  value: "USD",
  origin: {
    code: "global",      // Which scope provided this value
    level: "global"      // What level that scope is at
  }
}
```

### Field Types

The library supports multiple field types for configuration schemas:

**Text Field:**

Use text fields for free-form input values like merchant identifiers or custom strings. Text fields support optional default values.

```javascript
{
  name: "merchant_id",
  label: "Merchant ID",
  type: "text",
  default: ""
}
```

**Boolean Field:**

Use boolean fields for flag-like fields that only accept true/false values. Boolean fields support optional default values.

```javascript
{
  name: "enabled",
  label: "Enable Feature",
  type: "boolean",
  default: true
}
```

**Email Field:**

Use email fields for email addresses with automatic validation. Email fields support optional default values.

```javascript
{
  name: "admin_email",
  label: "Admin Email",
  type: "email",
  default: "admin@example.com"
}
```

**URL Field:**

Use URL fields for web addresses with automatic validation. URL fields support optional default values.

```javascript
{
  name: "api_endpoint",
  label: "API Endpoint",
  type: "url",
  default: "https://api.example.com"
}
```

**Phone Field:**

Use phone fields for telephone numbers with format validation. Phone fields support optional default values.

```javascript
{
  name: "support_phone",
  label: "Support Phone",
  type: "tel",
  default: "+1-555-123-4567"
}
```

**Password Field:**

Use password fields for sensitive credentials like API keys, tokens, and secrets. Password values are automatically encrypted when stored and decrypted when retrieved. An encryption key must be configured in the `.env` and given as an `input` to all the actions that need to access password fields.

```javascript
{
  name: "api_key",
  label: "API Key",
  type: "password",
  description: "Your secret API key"
}
```

See the [Password Encryption Guide](./password-encryption.md) for more details on encryption, key management, and security best practices.

**List Field (Dropdown):**

Use list fields when you need to restrict values to a predefined set of options. This is useful for settings like log levels, environment modes, or payment methods. List fields require both options and a default value.

The `selectionMode` field (required) controls whether users can select a single value or multiple values:

- `"single"`: Standard dropdown with single selection
- `"multiple"`: Allows multiple selections from the list

Single selection example:

```javascript
{
  name: "log_level",
  label: "Log Level",
  type: "list",
  selectionMode: "single",
  options: [
    { label: "Debug", value: "debug" },
    { label: "Info", value: "info" },
    { label: "Error", value: "error" }
  ],
  default: "info"
}
```

Multiple selection example:

```javascript
{
  name: "paymentMethods",
  label: "Enabled Payment Methods",
  type: "list",
  selectionMode: "multiple",
  options: [
    { label: "Credit Card", value: "credit_card" },
    { label: "PayPal", value: "paypal" },
    { label: "Apple Pay", value: "apple_pay" },
    { label: "Google Pay", value: "google_pay" }
  ],
  default: ["credit_card"]
}
```

> [!NOTE]
>
> For `selectionMode: "multiple"`, the `default` value must be an array of strings, even if only one option is selected by default.

### Field Descriptions with Links

All field types support an optional `description` property. Descriptions may include Markdown links using the `[label](url)` syntax. Only `http` and `https` URLs are allowed — any other scheme (e.g. `javascript:`) causes a validation error.

```javascript
{
  name: "api_key",
  label: "API Key",
  type: "password",
  description: "Your secret API key. See [how to generate an API key](https://docs.example.com/api-keys) for details."
}
```

**Dynamic List Field (Runtime-Resolved Options):**

Use a `dynamicList` field when the options cannot be known at development time, for example, when they need to be fetched from an external API. Both `options` and `default` are factory functions; call `resolveBusinessConfigSchema(schema, params)` to resolve them.

The `options` factory receives a `params` object provided by the caller and must return an array of `{ label, value }`, synchronously or via a Promise.

The `default` factory receives the resolved options and returns the default value. It is required for `selectionMode: "single"` and optional for `"multiple"` (falls back to `[]`).

Single-select example:

```javascript
import { fetchPaymentMethods } from "../lib/commerce.js";

{
  name: "paymentMethod",
  label: "Default Payment Method",
  type: "dynamicList",
  selectionMode: "single",
  options: async (params) => {
    const methods = await fetchPaymentMethods(params.SOME_API_KEY);
    return methods.map((m) => ({ label: m.title, value: m.code }));
  },
  default: (resolvedOptions) => resolvedOptions[0].value,
}
```

Multi-select example:

```javascript
{
  name: "paymentMethods",
  label: "Enabled Payment Methods",
  type: "dynamicList",
  selectionMode: "multiple",
  options: async (params) => {
    const methods = await fetchPaymentMethods(params.SOME_API_KEY);
    return methods.map((m) => ({ label: m.title, value: m.code }));
  },
  // No default — falls back to []
}
```

To resolve a schema that contains `dynamicList` fields, call:

```javascript
import { resolveBusinessConfigSchema } from "@adobe/aio-commerce-lib-config";

const resolved = await resolveBusinessConfigSchema(schema, params);
```

The returned schema contains only static field types.

Alternatively, pass `params` directly to `initialize` and it will resolve the schema and store it in one step, see [Initializing with a Dynamic Schema](#initializing-with-a-dynamic-schema).

### Conditional Fields by Commerce Environment

Each schema field accepts an optional `env` property to scope it to specific Commerce environment. The value is an array of env (`"paas"`, `"saas"`) and accepts any combination of one or more.

When `env` is omitted, the field applies to all Commerce environment. When `env` is set, the field is only relevant for the listed environment and can be filtered out for the others — for example, when rendering the configuration form in App Management for a SaaS Commerce instance.

```javascript
{
  name: "commerceTenantId",
  label: "Commerce Tenant ID",
  type: "text",
  env: ["saas"]
},
{
  name: "magentoCloudProjectId",
  label: "Magento Cloud Project ID",
  type: "text",
  env: ["paas"]
},
{
  name: "sharedApiKey",
  label: "Shared API Key",
  type: "password"
  // No `env` -> applies to all Commerce environments
}
```

## CLI Commands

The library provides CLI commands to help manage encryption for password fields. They are deprecated: use `aio commerce app config encryption setup` and `aio commerce app config encryption doctor` from the aio plugin `@adobe/aio-cli-plugin-commerce` instead.

```bash
# Generate and write an encryption key to your .env file
npx @adobe/aio-commerce-lib-config encryption setup

# Validate the configured encryption key
npx @adobe/aio-commerce-lib-config encryption validate
```

### `encryption setup`

Generates a new AES-256 encryption key and writes it to your `.env` file as `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY`. If a key already exists, it will be overwritten.

> [!TIP]
>
> Run this command once during initial setup if your configuration schema includes `password` fields. See the [Password Encryption](./password-encryption.md) documentation for full details.

### `encryption validate`

Validates that `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is present in your environment and correctly formatted as a 64-character hex string.

> [!TIP]
>
> This command is also available for manual verification or use in CI/CD pipelines where the encryption key must be confirmed before a build or deployment.

## Best Practices

1. **Provide schema defaults** - List fields require a `default`, for other fields they are optional, but recommended
2. **Use meaningful scope codes** - Makes it easier to identify scopes (e.g., `us-west-store` not `store1`)
3. **Validate configuration values** - Don't assume all values are valid in your runtime actions
4. **Use `getConfigurationByKey`** - Cleaner code when you only need a single value (returns null if key not found)
5. **Check for null when using `getConfigurationByKey`** - Always verify the config exists before using the value
