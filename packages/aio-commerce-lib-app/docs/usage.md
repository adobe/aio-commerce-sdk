# `@adobe/aio-commerce-lib-app` Documentation

## Overview

The `@adobe/aio-commerce-lib-app` library provides:

- **App Configuration**: Define, validate and read/parse configurations for Adobe Commerce App Builder applications
- **Business Configuration**: Generate and manage the runtime actions that power the `commerce/configuration/1` extension point.
- **Installation Management**: Generate and manage the runtime action that powers the app installation and upgrade flow.
- **Admin UI Configuration** (`commerce/backend-ui/2`): Generate and manage the runtime action and `workerProcess` declarations for Admin UI extensions on `commerce/backend-ui/2`. Currently supports grid column extensions, mass actions, order, invoice, credit memo, and return view buttons, native UI form replacements, and menu declarations.
- **Association Helpers**: Retrieve the Commerce instance the app is associated with from any runtime action via `getCommerceClient` and `getCommerceInstance`.
- **Event Emission**: Publish a configured I/O Event from any runtime action by provider key and event name via `publishEvent`.
- **Event Code Resolution**: Compute the I/O Events event code for a declared event via `resolveIoEventCode`, matching the prefixing rules used at installation time.

## Reference

See the [API Reference](./api-reference/README.md) for more details.

## How to use

### Setup

#### Recommended: Quick Setup

The fastest way to get started is using the `init` command, which automates the entire setup process:

```bash
npx @adobe/aio-commerce-lib-app init
```

The `init` command will:

- Create `app.commerce.config.*` with a template (prompts you to choose format and features if the file doesn't exist)
- Install required dependencies (`@adobe/aio-commerce-lib-app`, `@adobe/aio-commerce-sdk`, and `@adobe/aio-commerce-lib-config` when business configuration is enabled)
- For a TypeScript config, add missing `webpack-config.cjs` and root `tsconfig.json` files and install `typescript`, `ts-loader`, `@tsconfig/bases`, and `@types/node` as development dependencies
- For a TypeScript config, add or extend the `typecheck` package script to check generated actions and TypeScript Admin UI source
- Add the `postinstall` hook to your `package.json`
- Generate all required artifacts (`commerce/configuration/1` resources are only generated when `businessConfig` is defined in your config)
- Update your `app.config.yaml` and `install.yaml` with the appropriate extension references, including `commerce/configuration/1` only when applicable

The command automatically detects your package manager (npm, pnpm, yarn, or bun) by checking for lock files and uses the appropriate commands.

When `init` uses a TypeScript Commerce config, it also scaffolds any missing TypeScript build setup. It creates missing `webpack-config.cjs` and root `tsconfig.json` files, installs the required development dependencies, and adds the project typecheck scripts. Generated runtime actions remain JavaScript because they don't need TypeScript. The root tsconfig checks the Commerce config and generated Runtime actions while excluding Admin UI `web-src` (if it exists), which has its own independent tsconfig.

This scaffolding runs during `init` for both new and existing TypeScript Commerce configs. Existing project files are preserved, and only missing setup is added.

##### Migrating an Existing Project to TypeScript

There's no dedicated conversion command — `init` only scaffolds the TypeScript build setup, it doesn't rewrite your existing JavaScript files. To migrate an existing project manually:

1. Rename `app.commerce.config.js` (or `.mjs`/`.cjs`) to `app.commerce.config.ts` (or `.mts`/`.cts`), and add type annotations as needed. `defineConfig` is generic and infers types from your config shape, so this is optional.
2. Re-run `init` — it's idempotent, so it detects the existing project, scaffolds the missing `webpack-config.cjs` and root `tsconfig.json`, installs the required development dependencies, and adds the `typecheck` package script, without touching your existing runtime action files.
3. Optionally, convert individual runtime actions (registered under `src/*/actions/`) and custom installation scripts to `.ts` at your own pace — see [Custom Installation Steps](#custom-installation-steps) for the constraints on the latter.
4. Run `generate all` again to regenerate artifacts against the TypeScript config.

After running `init`, you'll need to:

1. Review and customize `app.commerce.config.*` with your app details
2. Build and deploy your app

#### Alternative: Manual Setup

If you need more control over the process:

1. Install the package and the required SDK peer dependency:

```bash
npm install @adobe/aio-commerce-lib-app @adobe/aio-commerce-sdk
```

> [!IMPORTANT]
>
> The generated runtime actions require `@adobe/aio-commerce-sdk` at runtime. Make sure it is installed before deploying your application.

Add a `postinstall` hook to your `package.json` to ensure that everything keeps running as expected after each install.

```json
{
  "scripts": {
    "postinstall": "npx aio-commerce-lib-app hooks postinstall"
  }
}
```

2. Create your app configuration file at your project root. The library supports multiple file formats:

- `app.commerce.config.js` - JavaScript (CommonJS or ESM, depending on `type` in `package.json`)
- `app.commerce.config.ts` - TypeScript
- `app.commerce.config.cjs` - CommonJS
- `app.commerce.config.mjs` - ES Module
- `app.commerce.config.mts` - ES Module TypeScript
- `app.commerce.config.cts` - CommonJS TypeScript

See [Defining Configuration](#defining-configuration) for all available fields and examples.

3. Generate all required artifacts:

```bash
npx @adobe/aio-commerce-lib-app generate all
```

This produces the following files, organized by extension point:

**`commerce/extensibility/1`**: App management:

- `src/commerce-extensibility-1/.generated/app.commerce.manifest.json`: a validated JSON representation of your app config
- `src/commerce-extensibility-1/.generated/actions/app-management/app-config.js`: serves the app configuration to the App Management UI
- `src/commerce-extensibility-1/.generated/actions/app-management/installation.js`: drives the installation flow, including any custom scripts you define
- `src/commerce-extensibility-1/ext.config.yaml`: extension manifest with the `pre-app-build` hook

Generated application code should import app metadata from `#app.commerce.config`. The alias points to a generated JavaScript compatibility module for every source config format.

**`commerce/configuration/1`**: Business configuration (generated when `businessConfig` is defined):

- `src/commerce-configuration-1/.generated/configuration-schema.json`: a validated JSON representation of your schema, generated for static schemas
- `src/commerce-configuration-1/.generated/actions/business-configuration/config.js`: handles retrieving and updating configuration values across scopes
- `src/commerce-configuration-1/.generated/actions/business-configuration/scope-tree.js`: handles scope hierarchy management for both Adobe Commerce and custom external scopes
- `src/commerce-configuration-1/ext.config.yaml`: extension manifest with the `pre-app-build` hook

> [!NOTE]
>
> Generated actions import app config through `#app.commerce.config`. When the business config schema contains `dynamicList` fields, no separate `configuration-schema.json` is generated. Generated actions resolve `dynamicList` fields on every request. Any external credentials a factory uses must be declared as `inputs` for each action that resolves the schema (in the corresponding `ext.config.yaml` of each action).

Generated Runtime actions always use `.js`.

**`commerce/backend-ui/2`**: Admin UI registration (generated when `adminUi` is defined):

- `src/commerce-backend-ui-2/ext.config.yaml`: extension manifest with the `pre-app-build` hook and `workerProcess` declarations derived from `runtimeAction` values
- `src/commerce-backend-ui-2/web-src/`: browser scaffold generated when iframe-based Admin UI features require a `view` operation. Existing `web-src/index.html` files are never overwritten. A separate required-file phase runs on every generation to ensure support files are present without replacing existing versions (e.g. a `.babelrc` file).

> [!NOTE]
>
> Generated actions default to the `nodejs:26` runtime. To pin a different runtime, set the `runtime` field on the action in the generated `ext.config.yaml`. Codegen preserves a `runtime` you set there, so it survives regeneration. Generated app-management and business-configuration packages declare `LOG_LEVEL` at the package level; action-specific inputs remain on their actions.

> [!IMPORTANT]
>
> The `pre-app-build` hook checks that every runtime action your config references is declared under `runtimeManifest.packages` and that its `function` file exists. `adminUi` actions must be declared in `src/commerce-backend-ui-2/ext.config.yaml`. `eventing` and `webhooks` actions must be declared in `src/commerce-extensibility-1/ext.config.yaml`, and webhook actions must also be web actions (`web: yes`). The build fails with the offending config path for every reference that does not resolve.

1. In your `app.config.yaml`, reference the generated extension configurations. If you have multiple extension points, add each as a new entry. Keep this order, with `commerce/extensibility/1` last, so that an upgrade works reliably:

```yaml
extensions:
  # Only include this if adminUi is defined in your app.commerce.config.*:
  commerce/backend-ui/2:
    $include: "src/commerce-backend-ui-2/ext.config.yaml"
  # Only include this if businessConfig is defined in your app.commerce.config.*:
  commerce/configuration/1:
    $include: "src/commerce-configuration-1/ext.config.yaml"
  commerce/extensibility/1:
    $include: "src/commerce-extensibility-1/ext.config.yaml"
```

The `init` command writes the entries in this order, and the `postinstall` hook reorders an existing `app.config.yaml` that is out of order (comments are kept, and extension points not listed above go last). The `pre-app-build` hook does the same as a safety net: it rewrites `app.config.yaml` and logs a one-off warning, then continues with the build. It also adds any missing extension entries to `app.config.yaml` and `install.yaml`. Because the build already started, it may not use the new entries, so the warning asks you to run the build again. When the order and the entries are already right, the hooks write nothing and log nothing. `init` and the `pre-app-build` hook also write `AIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build` and `AIO_FAIL_ON_HOOK_ERROR=pre-app-build` to the project `.env`. With `@adobe/aio-cli-plugin-app` 15 or later, `aio app build` and `aio app deploy` then reload `app.config.yaml` after the hook, so added or removed extensions take effect in the same run, and fail when the hook fails. The CLI reads `.env` when it starts, so the first build after `init` may not see them. This works with `@adobe/aio-cli` 12 or later. Older versions ignore them, so a build that adds entries needs a second run, and the hook says so.

When a domain is removed from `app.commerce.config.*`, `generate actions` (and so `generate all`, `init` and the `postinstall` hook) cleans up what lib-app generated for it. Today this applies to `commerce/configuration/1` once `businessConfig.schema` is gone:

- It deletes the generated actions and the configuration schema file, then removes the generated folders that end up empty. Other files in those folders, and `.env`, stay.
- It deletes `ext.config.yaml` only if it matches what lib-app generates today, ignoring comments and formatting. If you changed it, it stays with a warning, and the extension entries in `app.config.yaml` and `install.yaml` stay too. Otherwise it removes those entries.
- For `commerce/backend-ui/2` it only removes the entries. The `ext.config.yaml` and `web-src` files stay with a warning, because they may contain your own code.

The `pre-app-build` hook of `commerce/extensibility/1` runs the same cleanup. It runs last in a build, so it does not affect other extensions' builds, and the removal takes effect from the next build. It logs nothing for what it deletes and warns only about what it had to keep.

5. In your `install.yaml`, add the extension point references. If you have multiple extension points, add each as a new entry:

```yaml
extensions:
  - extensionPointId: commerce/extensibility/1
  # Only include this if businessConfig is defined in your app.commerce.config.*:
  - extensionPointId: commerce/configuration/1
  # Only include this if adminUi is defined in your app.commerce.config.*:
  - extensionPointId: commerce/backend-ui/2
```

### Defining Configuration

The current app configuration definition contains the following sections:

- **metadata**: Application metadata
- **businessConfig**: Business configuration schema
- **eventing**: Eventing configuration
- **installation**: Installation configuration
- **adminUi**: Admin UI registration on `commerce/backend-ui/2`

#### Application Metadata

Application metadata is required and identifies your application:

```typescript
{
  metadata: {
    id: "my-commerce-app",
    displayName: "My Commerce App",
    version: "1.0.0",

    description: "A custom Adobe Commerce application for XYZ purpose",
    upgradeMode: "auto", // optional; "auto" (default) or "manual"
  }
}
```

##### Validation Rules:

- **id**: Must contain only alphanumeric characters and dashes
- **displayName**: Maximum 50 characters
- **description**: Maximum 255 characters
- **version**: Must follow semantic versioning format (e.g., `1.0.0`, `2.1.3`)
- **upgradeMode** (optional): `"auto"` (default) or `"manual"` — controls whether a planned upgrade runs automatically after a deploy or waits for manual review. See [Upgrading a Deployed App](#upgrading-a-deployed-app).

#### Business Configuration Schema

The `businessConfig.schema` field defines the configuration parameters for your application:

```javascript
businessConfig: {
  schema: [
    {
      name: 'apiKey',
      type: 'text',
      label: 'API Key',
      description: 'Your API key for the service',
      requiredFor: ['save', 'installation'],
    },
    {
      name: 'environment',
      type: 'list',
      label: 'Environment',
      selectionMode: 'single',
      options: [
        { label: 'Production', value: 'prod' },
        { label: 'Sandbox', value: 'sandbox' },
      ],
      default: 'sandbox',
    },
  ],
}
```

Use the optional `requiredFor` array to mark a field as required. It works with every field type. Leave it out if the field is optional.

A required field must have a value. An empty string (`""`) or an empty list (`[]`) counts as no value. For boolean fields, both `true` and `false` count as values. The property works as a list accepting the following values:

- `"save"`: the field cannot be saved without a value. This is checked only when the field is part of the update. Sending `null` clears the value at that scope; this is allowed only if the field still gets a value from a parent scope or its default. If the check fails, the request returns HTTP 400 and nothing is saved.
- `"installation"` / `"upgrade"`: the app cannot be installed or upgraded until the field has a value in the global scope. The field's default counts. Values set only on other scopes do not count. Only fields that apply to the connected Commerce environment are checked. If a value is missing, the start request returns HTTP 409 with code `missing-required-configuration` and a `fields` array listing the missing fields. Set those values and start the pending plan again. Planning and uninstall are not affected.

For detailed information about available field types and their usage, see the [`@adobe/aio-commerce-lib-config` documentation](../../aio-commerce-lib-config/docs/usage.md#field-types).

#### Eventing Configuration

The `eventing` field allows you to configure event sources for your application. There are two types of event sources: **commerce** (for Adobe Commerce events) and **external** (for third-party events).

```javascript
eventing: {
  commerce: [
    {
      provider: {
        label: "My Commerce Events",
        description: "Events from Adobe Commerce",
        key: "my-commerce-provider", // optional
      },
      events: [
        {
          name: "plugin.order_placed",
          fields: [
            { name: "order_id" },
            { name: "customer_id" },
          ],
          runtimeActions: ["my-package/handle-order"],
          description: "Triggered when an order is placed",
        },
        {
          name: "observer.catalog_update",
          fields: [
            { name: "product_id", source: "catalog" },
          ],
          runtimeActions: ["my-package/sync-catalog"],
          description: "Triggered when catalog is updated",
        },
        {
          name: "observer.catalog_product_save_after",
          fields: [
            { name: "price" },
            { name: "_origData" },
            { name: "quoteId" , source: "context_checkout_session.get_quote.get_id" },
          ],
          rules: [
            {
              field: "price",
              operator: "lessThan",
              value: "300.00",
            },
          ],
          runtimeActions: ["my-package/handle-product"],
          description: "Triggered when a product is saved with price filter",
        },
      ],
    },
  ],
  external: [
    {
      provider: {
        label: "External Events Provider",
        description: "Events from third-party services",
      },
      events: [
        {
          name: "webhook_received",
          label: "Webhook Received",
          description: "Triggered when a webhook is received",
          runtimeActions: ["my-package/handle-webhook"],
        },
        {
          name: "external_notification",
          label: "External Notification",
          description: "Triggered by external notification",
          runtimeActions: ["my-package/handle-notification"],
        },
      ],
    },
  ],
}
```

##### Commerce Events:

- **name**: Must start with `plugin.` or `observer.` followed by lowercase letters and underscores (e.g., `plugin.order_placed`, `observer.catalog_update`)
- **label**: Display name for the event (max 100 characters)
- **description**: Description of the event (max 255 characters)
- **fields**: Array of field objects. Each field object must have:
  - **name** (required): The field name.
  - **source** (optional): A string value for the field source (e.g., `"catalog"`, `"order"`)
- **rules**: Optional array of filtering rules. Each rule must have:
  - **field**: The field name to filter on
  - **operator**: The comparison operator. Valid values: `"greaterThan"`, `"lessThan"`, `"equal"`, `"regex"`, `"in"`, `"onChange"`
  - **value**: The value to compare against
- **destination**: Optional destination for the event. Must be a valid destination name.
- **prioritary**: Optional boolean value to indicate if the event is prioritary.
- **force**: Optional boolean value to indicate if the event should be forced.
- **runtimeActions**: Array of runtime actions to invoke when the event is triggered, each in the format `<package>/<action>` (e.g., `["my-package/my-action"]`) and declared in `src/commerce-extensibility-1/ext.config.yaml`. Multiple actions can be specified to handle the same event.
- **env**: Optional array of Commerce environments the event applies to. See [Environment Scoping (Events)](#environment-scoping-events).

##### External Events:

- **name**: Word characters (letters, digits, underscore), hyphens, underscores, and dots (e.g., `external_event`, `webhook.received`, `my-event_123`)
- **label**: Display name for the event (max 100 characters)
- **description**: Description of the event (max 255 characters)
- **runtimeActions**: Array of runtime actions to invoke when the event is triggered, each in the format `<package>/<action>` (e.g., `["my-package/my-action"]`) and declared in `src/commerce-extensibility-1/ext.config.yaml`. Multiple actions can be specified to handle the same event.
- **env**: Optional array of Commerce environments the event applies to. See [Environment Scoping (Events)](#environment-scoping-events).

##### Provider Configuration:

- **label**: Display name for the provider (max 100 characters)
- **description**: Description of the provider (max 255 characters)
- **key**: Optional unique key for the provider (max 50 characters, alphanumeric with hyphens)

Both `commerce` and `external` arrays are optional, you can configure one, both, or neither depending on your application's needs.

##### Environment Scoping (Events)

Each event accepts an optional `env` property to scope it to specific Commerce environments. The value is an array of environments (`"paas"`, `"saas"`) and accepts any combination of one or more. This mirrors the [environment scoping available for Business Configuration fields](https://github.com/adobe/aio-commerce-sdk/blob/main/packages/aio-commerce-lib-config/docs/usage.md#conditional-fields-by-commerce-environment).

When `env` is omitted, the event applies to all Commerce environments. When `env` is set, the event is only created at install time on the listed environments. If every event in a provider is scoped to environments that do not match the target, the whole provider is skipped: no I/O Events provider is created, and no registration is made.

```javascript
eventing: {
  commerce: [
    {
      provider: { label: "Orders", description: "Order events" },
      events: [
        {
          name: "observer.sales_order_place_after",
          description: "Triggered when an order is placed",
          runtimeActions: ["my-package/on-order"],
          fields: [{ name: "increment_id" }],
          env: ["saas"], // only created on SaaS instances
        },
        {
          name: "observer.catalog_product_save_after",
          description: "Triggered when a product is saved",
          runtimeActions: ["my-package/on-product"],
          fields: [{ name: "sku" }],
          // No `env` -> applies to all Commerce environments
        },
      ],
    },
  ],
}
```

An empty `env` array is rejected at validation time, as is any value other than `"paas"` or `"saas"`.

#### Webhooks Configuration

The `webhooks` field allows you to register [Adobe Commerce webhooks](https://developer.adobe.com/commerce/extensibility/webhooks/) for your application. Each webhook entry either resolves its target URL from a runtime action (`runtimeAction`) or provides an explicit `url` inside the `webhook` object.

```javascript
webhooks: [
  {
    label: "Validate stock",
    description: "Inventory check before order placement.",
    runtimeAction: "my-package/validate-stock",
    webhook: {
      webhook_method: "observer",
      webhook_type: "before",
      batch_name: "stock",
      hook_name: "validate",
      method: "POST",
    },
  },
  {
    label: "Audit log",
    description: "Posts to an external audit endpoint.",
    webhook: {
      webhook_method: "observer",
      webhook_type: "after",
      batch_name: "audit",
      hook_name: "log",
      method: "POST",
      url: "https://example.com/audit",
    },
  },
];
```

`webhook_type` must be either `"before"` or `"after"`, and `method` must be `"POST"`, `"PUT"`, `"DELETE"`, or `"GET"`. Other values are rejected before any Commerce changes are applied.

Each webhook entry supports:

- **label**: Display name for the webhook.
- **description**: Description of what the webhook does.
- **category**: Optional conflict-detection category. One of `"validation"`, `"append"`, `"modification"`.
- **runtimeAction**: The runtime action that resolves the webhook URL, in the format `<package>/<action>`. It must be a web action declared in `src/commerce-extensibility-1/ext.config.yaml`. The SDK derives the public action URL at install time and injects it into the webhook payload. **Mutually exclusive with `webhook.url`** — use one or the other, never both.
- **requireAdobeAuth**: Optional boolean (runtime-action webhooks only). When not `false`, the webhook is registered with Adobe OAuth credentials.
- **webhook**: The webhook payload sent to Commerce (`webhook_method`, `webhook_type`, `batch_name`, `hook_name`, `method`, and optional `url`, `fields`, `rules`, `headers`, `priority`, `required`, timeouts, and `ttl`). When `runtimeAction` is omitted, `webhook.url` is required and must be an explicit HTTPS URL pointing to your handler endpoint.
- **env**: Optional array of Commerce environments the webhook applies to. See [Environment Scoping (Webhooks)](#environment-scoping-webhooks).

##### `runtimeAction` vs `webhook.url`

These two properties are the mutually exclusive ways to specify where Commerce sends the webhook request:

- **`runtimeAction`** — use this when the handler lives inside your App Builder app. Provide the action path (`<package>/<action>`), and the SDK resolves the public Runtime URL automatically at install time. This is the recommended approach for logic you own and deploy alongside the app.

- **`webhook.url`** — use this when the handler is an external endpoint: a third-party service, a middleware platform, or any HTTPS URL outside of App Builder. The URL is passed to Commerce as-is; the SDK does not validate or modify it.

##### Environment Scoping (Webhooks)

Like events, each webhook entry accepts an optional `env` property (`"paas"`, `"saas"`) to scope it to specific Commerce environments. When omitted, the webhook applies to all environments; when set, it is only subscribed at install time on the listed environments.

```javascript
webhooks: [
  {
    label: "Validate stock on PaaS",
    description: "Inventory check that only exists on Adobe Commerce (PaaS).",
    runtimeAction: "my-package/validate-stock",
    env: ["paas"], // only subscribed on PaaS instances
    webhook: {
      webhook_method: "observer",
      webhook_type: "before",
      batch_name: "stock",
      hook_name: "validate",
      method: "POST",
    },
  },
  {
    label: "Audit log",
    description: "Applies to every environment (no env declared).",
    runtimeAction: "my-package/audit",
    webhook: {
      webhook_method: "observer",
      webhook_type: "after",
      batch_name: "audit",
      hook_name: "log",
      method: "POST",
    },
  },
];
```

An empty `env` array is rejected at validation time, as is any value other than `"paas"` or `"saas"`.

#### Custom Installation Process

The `installation` field allows you to configure custom scripts and messages for the application installation process.

##### Installation Messages

You can define messages that will be displayed to users before and after the installation process:

```javascript
installation: {
  messages: {
    preInstallation: "This App requires configuration A & B to be completed before clicking Install.",
    postInstallation: "Configure your email settings to complete the setup.",
  },
}
```

###### Message Fields:

- **preInstallation** (optional): Message displayed to users before installation starts (max 1000 characters)
- **postInstallation** (optional): Message displayed to users after installation completes (max 1000 characters)

Both message fields are optional. You can provide one, both, or neither depending on your needs.

##### Custom Installation Steps

The `installation.customInstallationSteps` field allows you to define custom scripts that run during the application installation process. These scripts are pre-loaded and executed in the order they are defined.

> [!IMPORTANT]
>
> Two custom installation steps cannot have the same name. Step names must be unique.

```javascript
installation: {
  messages: {
    preInstallation: "Please ensure all prerequisites are met before installation.",
  },

  customInstallationSteps: [
    {
      script: "./scripts/configure-webhooks.js",
      name: "Configure Webhooks",
      description: "Set up webhook endpoints for order notifications",
    },
    {
      script: "./scripts/initialize-database.js",
      name: "Initialize Database",
      description: "Create required database tables and indexes",
    },
  ];
}
```

###### Configuration Fields:

- **script**: Path to the `.js` or `.ts` script file **relative to your project root**. For example:
  - `"./scripts/setup.js"` - Script in a `scripts` folder at project root
  - `"./src/installation/configure.ts"` - Script in a nested directory
  - `"./setup.js"` - Script at project root

  The generation process will automatically resolve these paths to the correct relative imports in the generated installation action.

- **name**: Display name for the installation step (max 255 characters)
- **description**: Description of what the step does (max 255 characters)

###### Script Requirements:

Your custom installation scripts must export a default function using the `defineCustomInstallationStep` helper (you can return anything from it):

```typescript
import { defineCustomInstallationStep } from "@adobe/aio-commerce-lib-app/management";

/**
 * Custom installation script with type-safe parameters
 */
export default defineCustomInstallationStep(async (config, context) => {
  const { logger, params } = context;
  logger.info("Installation step started");

  // Your installation logic here

  logger.info("Installation step completed");
  return {
    status: "success",
    message: "Custom installation step completed",
    timestamp: new Date().toISOString(),
  };
});
```

To authenticate against Adobe APIs, resolve the IMS credentials from the step context:

```typescript
import { resolveImsAuthParams } from "@adobe/aio-commerce-lib-auth";

// Inside a custom installation step handler
const { clientId, imsOrgId } = resolveImsAuthParams(context.params);
```

##### Example: Successful Installation Script

```typescript
// scripts/configure-webhooks.js (at project root)
import { defineCustomInstallationStep } from "@adobe/aio-commerce-lib-app/management";

/**
 * Configures webhook endpoints for the application
 */
export default defineCustomInstallationStep(async (config, context) => {
  const { logger, params } = context;
  logger.info("Setting up webhook endpoints...");

  // Access typed config properties with autocompletion
  logger.info(`Configuring webhooks for ${config.metadata.displayName}`);

  // Simulate webhook configuration
  await new Promise((resolve) => setTimeout(resolve, 500));
  logger.info("Webhook endpoints configured successfully");

  return {
    status: "success",
    message: "Webhooks configured",
    timestamp: new Date().toISOString(),
  };
});
```

##### Example: Script with Error Handling

```typescript
// scripts/initialize-database.js (at project root)
import { defineCustomInstallationStep } from "@adobe/aio-commerce-lib-app/management";

/**
 * Initializes database tables and indexes
 */
export default defineCustomInstallationStep(async (config, context) => {
  const { logger } = context;
  logger.info("Initializing database...");

  try {
    // Example: Check if required configuration exists
    if (!config.businessConfig?.schema) {
      throw new Error("Business configuration schema is required");
    }

    logger.info(
      `Setting up database for ${config.metadata.displayName} v${config.metadata.version}`,
    );

    // Simulate database initialization
    await new Promise((resolve) => setTimeout(resolve, 1000));
    logger.info("Database initialized successfully");

    return {
      status: "success",
      message: "Database tables and indexes created",
      tables: ["orders", "customers", "products"],
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`Database initialization failed: ${errorMessage}`);
    throw error; // Re-throw to fail the installation step
  }
});
```

##### Important Notes:

- Scripts **must** use `export default` to export the main function (named exports like `export { run }` are not supported)
- Scripts are executed **sequentially** in the order defined in the configuration
- Scripts run after eventing, webhooks and Admin UI are set up, so they can rely on them. The same applies to upgrades and uninstallations: each script's `uninstall` runs after the eventing, webhooks and Admin UI registrations are removed. If any of these steps fails, no script runs.
- If any script throws an error, the entire installation fails and subsequent scripts are not executed
- If you retry a failed installation, upgrade or uninstallation, the scripts that already succeeded don't run again. A script interrupted before it finished, for example by a timeout, runs again.
- Scripts have access to the complete app configuration and can use it to make decisions

##### Custom Installation Steps During an Upgrade

Custom installation steps behave like database migrations across an upgrade: each step's `install` runs once, the first time its `name` shows up, and is never re-run afterward.

- **Adding a step**: give it a new `name` and its `install` runs on the next upgrade, same as a fresh install.
- **Editing a step that already ran**: don't. Changing a step's script after it has run does **not** re-run it on upgrade, so the change silently has no effect. To change behavior, add a new step with a different `name` instead. (If you point an existing `name` at a different `script` path, the upgrade logs a warning, but still does not re-run it.)
- **Removing a step**: once a step is no longer in `customInstallationSteps`, its script is no longer deployed, so its `uninstall` can't run, neither during the upgrade that removes it nor when the app is uninstalled. The upgrade plan warns about it, and nothing runs for it.

Two things follow from this:

- Prefer the object form (`{ install, uninstall }`) over the plain function form for any step you may need to clean up later — a step with no `uninstall` can't be cleaned up when the app is uninstalled.
- Keep a step in `customInstallationSteps` for as long as its `uninstall` may need to run.

#### Admin UI Configuration

The `adminUi` field declares Admin UI registrations for the `commerce/backend-ui/2` extension point. Unlike `commerce/backend-ui/1`, which required a dedicated registration action, V2 reads the registration directly from the `app-config` endpoint — no separate registration action is generated. Every field of `adminUi` is optional — configure only the extension points your application needs. When defined, `init` and `generate all` automatically wire up the extension, including the `pre-app-build` hook and the `workerProcess` declarations in `ext.config.yaml`.

View-based features also get a minimal `web-src/` scaffold when the resolved `view` entrypoint does not exist yet. The scaffold uses `.tsx` files when the Commerce config uses a TypeScript extension and `.jsx` files otherwise, independently of Runtime action TypeScript enablement. A TypeScript `web-src/tsconfig.json` checks only the Admin UI source and remains independent from the root config. Generation also runs a required-file phase that ensures a set of web source support files is present even when the source scaffold already exists, without replacing existing versions. The current set includes `web-src/.babelrc`, which selects React's automatic JSX transform for each environment so development builds retain JSX diagnostics while production builds do not emit `jsxDEV` calls. If `BABEL_ENV` is set, keep it synchronized with `NODE_ENV`, because Babel gives `BABEL_ENV` precedence when selecting the configuration environment. The scaffold imports app metadata from `#app.commerce.config`, so custom Admin UI code should use the same alias instead of importing generated files by path. Currently supported: grid column extensions, mass actions, order, invoice, credit memo, and return view buttons, native UI form replacements, and menu declarations. For details on each extension point, see the [Admin UI SDK Extension Points documentation](https://developer.adobe.com/commerce/extensibility/admin-ui-sdk/extension-points/).

##### Custom-Attribute Grid Columns

Declare `adminUi.creditMemo.customAttributeGridColumns` to display serialized Credit Memo custom attributes. Unlike Runtime-backed `gridColumns`, this section requires only `columns`: no `runtimeAction` or column `type`. Section `label` and `description` are optional, nonempty strings used in App Management lifecycle summaries. It can coexist with `creditMemo.gridColumns`.

```ts
adminUi: {
  creditMemo: {
    customAttributeGridColumns: {
      label: "Credit Memo details",
      description: "Displays serialized Credit Memo attributes.",
      columns: [
        {
          id: "refund_reason",
          label: "Refund reason",
          align: "left",
          attribute_code: "reason",
          aclProtected: true,
          filter: { type: "text", conditions: ["eq", "contains"] },
        },
        {
          id: "appeasement",
          label: "Appeasement",
          align: "center",
          attribute_code: "is_appeasement",
          filter: { type: "boolean" },
        },
      ],
    },
  },
}
```

Only `creditMemo` is supported. `columns` must be a nonempty array. Each column requires nonblank `id` and `label`, `align` (`left`, `center`, or `right`), and an `attribute_code` of 1–255 ASCII letters, digits, or underscores. The `id` identifies the UI column independently of its storage `attribute_code`. Column IDs must remain unique after Commerce sanitization, including across Runtime and custom-attribute columns for the same grid. `aclProtected` is an optional boolean.

Declarations outside `adminUi.creditMemo`, including under misspelled entity names, are removed during validation as unknown fields.

Omit `filter` for display-only text cells. A boolean filter accepts only `{ type: "boolean" }`, without `conditions`. A text filter requires a nonempty `conditions` array containing only `eq`, `neq`, or `contains`; their order is preserved. `null`, `type: "string"`, legacy `override`/`source` bindings, Runtime bindings, and host-owned identity or ACL fields are rejected.

An app with only custom-attribute columns still registers its Admin UI configuration through `app-config` on `commerce/extensibility/1`. It does not need `commerce/backend-ui/2`, worker handlers, or a web frontend unless another component requires them. Column changes participate in installation and upgrade planning.

Commerce must have a compatible custom-attribute column provider installed. Filtering also requires its Search provider and the corresponding feature/index configuration. These deployment requirements are checked by Commerce, not inferred from the TypeScript configuration; declaring a filter does not enable a flag or rebuild an index.

##### Grid Columns

Runtime-backed columns use `gridColumns`. Columns read directly from serialized Commerce custom attributes use [`customAttributeGridColumns`](#custom-attribute-grid-columns) instead; these do not need a Runtime action.

The `workerProcess` entries are derived automatically from the `runtimeAction` values — you only need to provide the handler implementations and declare them under `runtimeManifest` in `src/commerce-backend-ui-2/ext.config.yaml`.

```ts
export default defineConfig({
  adminUi: {
    order: {
      gridColumns: {
        label: "Order fulfillment data",
        description: "Adds fulfillment status and risk score to the order grid",
        runtimeAction: "orders/fetch-order-grid-data",
        columns: [
          {
            id: "fulfillment_status",
            label: "Fulfillment",
            type: "string",
            align: "left",
          },
          { id: "risk_score", label: "Risk", type: "integer", align: "right" },
        ],
      },
    },
    product: {
      gridColumns: {
        label: "Product inventory data",
        description: "Adds inventory status to the product grid",
        runtimeAction: "products/fetch-product-grid-data",
        columns: [
          {
            id: "inventory_status",
            label: "Inventory",
            type: "string",
            align: "left",
          },
        ],
      },
    },
    customer: {
      gridColumns: {
        label: "Customer loyalty data",
        description: "Adds loyalty tier to the customer grid",
        runtimeAction: "customers/fetch-customer-grid-data",
        columns: [
          {
            id: "loyalty_tier",
            label: "Loyalty Tier",
            type: "string",
            align: "left",
          },
        ],
      },
    },
    invoice: {
      gridColumns: {
        label: "Invoice payment data",
        description: "Adds payment status to the invoice grid",
        runtimeAction: "invoices/fetch-invoice-grid-data",
        columns: [
          {
            id: "payment_status",
            label: "Payment Status",
            type: "string",
            align: "left",
          },
        ],
      },
    },
    creditMemo: {
      gridColumns: {
        label: "Credit memo refund data",
        description: "Adds refund status to the credit memo grid",
        runtimeAction: "credit-memos/fetch-credit-memo-grid-data",
        columns: [
          {
            id: "refund_status",
            label: "Refund Status",
            type: "string",
            align: "left",
          },
        ],
      },
    },
    shipment: {
      gridColumns: {
        label: "Shipment carrier data",
        description: "Adds carrier to the shipment grid",
        runtimeAction: "shipments/fetch-shipment-grid-data",
        columns: [
          {
            id: "carrier",
            label: "Carrier",
            type: "string",
            align: "left",
          },
        ],
      },
    },
    newsletter: {
      gridColumns: {
        label: "Newsletter engagement data",
        description:
          "Adds subscription source to the newsletter subscriber grid",
        runtimeAction: "newsletter/fetch-subscriber-grid-data",
        columns: [
          {
            id: "subscription_source",
            label: "Source",
            type: "string",
            align: "left",
          },
        ],
      },
    },
  },
});
```

###### Field Reference:

- **label**: Required, non-empty string — displayed in App Management during installation
- **description**: Required, non-empty string — displayed in App Management during installation
- **runtimeAction**: Required — `<package>/<action>` path matching a handler you implement; the SDK registers it as a `workerProcess` operation automatically
- **columns**: Required array (at least one entry); each column requires:
  - **id**: non-empty string — stable column identifier, also used as the response data key
  - **label**: non-empty string — column header displayed in the grid
  - **type**: one of `"boolean"`, `"date"`, `"datetime"`, `"float"`, `"integer"`, `"string"`
  - **align**: one of `"left"`, `"center"`, `"right"`
  - **aclProtected** (optional): boolean — when `true`, Commerce generates a per-app nested ACL resource for this column in the Adobe Commerce User Roles tree, so admins can grant or deny it per role; roles without the resource don't see the column. Derive the id with `getGridColumnAclResourceId` from `@adobe/aio-commerce-lib-admin-ui/api`. See the [`@adobe/aio-commerce-lib-admin-ui` Permission Client documentation](../../aio-commerce-lib-admin-ui/docs/usage.md#permission-client).

Each of `order`, `product`, `customer`, `invoice`, `creditMemo`, `shipment`, and `newsletter` is optional — configure only the grids your application extends. Only `order`, `product`, and `customer` also support `massActions`. Order, invoice, and credit memo support `viewButtons`; shipment and newsletter support `gridColumns` only. Returns (`rma`) support `viewButtons` only, with no grid columns or mass actions.

##### Invoice View Buttons

`adminUi.invoice.viewButtons` declares buttons on the invoice detail page in Commerce Admin. Like order buttons, `type: "view"` opens an iframe and `type: "worker"` invokes a registered runtime action. Invoice view buttons may also set an optional `title` for the iframe page.

```typescript
adminUi: {
  invoice: {
    viewButtons: [
      {
        id: "invoice-details",
        label: "Invoice details",
        type: "view",
        path: "#/invoice-details",
        title: "Custom invoice details",
        sortOrder: 100,
        sandboxPermissions: ["allow-modals"],
      },
      {
        id: "send-invoice",
        label: "Send invoice",
        type: "worker",
        runtimeAction: "invoice/send",
        timeout: 15,
        sortOrder: 110,
        confirm: { message: "Send this invoice?" },
        notifications: {
          success: "Invoice sent successfully.",
          error: "Unable to send the invoice.",
        },
      },
    ],
  },
}
```

The SDK generates the required web and worker operations, and includes invoice buttons in installation and upgrade planning. Button ids must be unique after Commerce sanitization. Common fields and variant restrictions match order buttons below, with `title` supported only on invoice, credit memo, and return `view` buttons.

Use `@adobe/aio-commerce-lib-admin-ui/invoice-view-buttons` for invoice worker request/response and ACL helpers. Iframe pages use `useInvoiceViewButtonContext` from `@adobe/aio-commerce-lib-admin-ui/web`.

##### Credit Memo View Buttons

`adminUi.creditMemo.viewButtons` declares buttons on the credit memo detail page in Commerce Admin. They follow the same rules as invoice buttons, including the optional `title` on `view` buttons.

```typescript
adminUi: {
  creditMemo: {
    viewButtons: [
      {
        id: "credit-memo-details",
        label: "Credit memo details",
        type: "view",
        path: "#/creditmemo",
        title: "Custom credit memo details",
      },
      {
        id: "refund-offline",
        label: "Refund Offline",
        type: "worker",
        runtimeAction: "creditmemo/refund-offline",
        confirm: { message: "Refund this credit memo offline?" },
        notifications: {
          success: "Credit memo refunded successfully.",
          error: "Unable to refund the credit memo.",
        },
      },
    ],
  },
}
```

Use `@adobe/aio-commerce-lib-admin-ui/credit-memo-view-buttons` for credit memo worker request/response and ACL helpers. Iframe pages use `useCreditMemoViewButtonContext` from `@adobe/aio-commerce-lib-admin-ui/web`.

##### Return View Buttons

`adminUi.rma.viewButtons` declares buttons on the return (RMA) detail page in Commerce Admin. They follow the same rules as invoice buttons, including the optional `title` on `view` buttons. Returns do not support `gridColumns` or `massActions`.

```typescript
adminUi: {
  rma: {
    viewButtons: [
      {
        id: "return-details",
        label: "Return details",
        type: "view",
        path: "#/return",
        title: "Custom return details",
      },
      {
        id: "custom-return-flow",
        label: "Custom Return Flow",
        type: "worker",
        runtimeAction: "rma/custom-flow",
        confirm: { message: "Run the custom return flow?" },
        notifications: {
          success: "Custom return flow completed.",
          error: "Unable to run the custom return flow.",
        },
      },
    ],
  },
}
```

The SDK generates the required web and worker operations, and includes return buttons in installation and upgrade planning. Return view button ids must be unique after Commerce sanitization.

Use `@adobe/aio-commerce-lib-admin-ui/rma-view-buttons` for return worker request/response and ACL helpers. Commerce POSTs `{ rmaId, buttonId }` to the worker with the request ID in the `X-Request-ID` header. Iframe pages use `useRmaViewButtonContext` from `@adobe/aio-commerce-lib-admin-ui/web`, which reads `rmaId` from the iframe URL.

##### Order View Buttons

`adminUi.order.viewButtons` declares buttons that appear on the order detail page in Commerce Admin. Each entry has a `type` discriminator:

- **`type: "view"`** — loads the in-app URL given by `path` inside an iframe. The SDK automatically adds a `view` operation pointing at `index.html` when at least one view button is present.
- **`type: "worker"`** — invokes the `workerProcess` operation named by `runtimeAction`, resolved by App Registry at runtime. The SDK registers the `workerProcess` entry automatically.

```javascript
adminUi: {
  order: {
    viewButtons: [
      {
        type: "view",
        id: "delete-order",
        label: "Delete",
        description: "Permanently removes the order and its associated records.",
        path: "#/delete-order",
        level: 0,
        sortOrder: 80,
        sandboxPermissions: ["allow-modals", "allow-popups"],
        confirm: { message: "Are you sure you want to delete this order?" },
      },
      {
        type: "worker",
        id: "sync-inventory",
        label: "Sync inventory",
        description: "Pushes the latest stock counts for this order's items to the ERP.",
        runtimeAction: "orders/sync-inventory",
        timeout: 15,
        level: 1,
        sortOrder: 10,
        notifications: {
          success: "Inventory synced successfully.",
          error: "Inventory sync failed. Check the runtime logs.",
        },
      },
    ],
  },
}
```

###### Field applicability by variant

| Field                | Common | `view` only | `worker` only |
| :------------------- | :----: | :---------: | :-----------: |
| `id`                 |   x    |             |               |
| `label`              |   x    |             |               |
| `level`              |   x    |             |               |
| `sortOrder`          |   x    |             |               |
| `confirm`            |   x    |             |               |
| `notifications`      |   x    |             |               |
| `path`               |        |      x      |               |
| `sandboxPermissions` |        |      x      |               |
| `allow`              |        |      x      |               |
| `runtimeAction`      |        |             |       x       |
| `timeout`            |        |             |       x       |

The `view` and `worker` variants are strict: `runtimeAction`/`timeout` on a `view` button and `path`/`sandboxPermissions`/`allow` on a `worker` button are rejected at validation time.

###### Field Reference:

Shared fields (both types):

- **id**: Required — stable button identifier served to Commerce as-is
- **label**: Required — on-button text rendered in Admin
- **description**: Optional — human-readable summary exposed via `app-config` for installation tooling
- **level**: Optional — `-1`, `0`, or `1`
- **sortOrder**: Optional — positive number controlling display order
- **confirm**: Optional — `{ title?, message? }` confirmation dialog before the handler runs
- **notifications**: Optional — `{ success?, error? }` toast strings displayed after the handler returns
- **aclProtected**: Optional — boolean; when `true`, Commerce generates a per-app nested ACL resource for this button in the Adobe Commerce User Roles tree, so admins can grant or deny it per role; roles without the resource don't see the button and are blocked from invoking it. Derive the id with `getOrderViewButtonAclResourceId` from `@adobe/aio-commerce-lib-admin-ui/api`. See the [`@adobe/aio-commerce-lib-admin-ui` Permission Client documentation](../../aio-commerce-lib-admin-ui/docs/usage.md#permission-client).

`type: "view"` specific:

- **path**: Required — in-app iframe URL (e.g. `#/delete-order`)
- **sandboxPermissions**: Optional — array of `"allow-downloads"`, `"allow-modals"`, `"allow-popups"`
- **allow**: Optional — array of `"autoplay"`, `"microphone"`. Sets the iframe `allow` attribute so the page can autoplay media or use the microphone.

`type: "worker"` specific:

- **runtimeAction**: Required — `<package>/<action>` path; the SDK registers it as a `workerProcess` operation automatically
- **timeout**: Optional — positive number (seconds)

For the handler wire contract (request/response shapes), see `@adobe/aio-commerce-lib-admin-ui/order-view-buttons`.

##### Native UI Form Replacements

`adminUi.nativeUi.replacedPages` replaces supported native Commerce Admin forms with pages from the app's `web-src`. Each replacement requires a supported `target`, an app route in `path`, and a `title`. `sandboxPermissions` and `allow` are optional and use the same values as other iframe-based extension points. The SDK enables the `view` operation and web source when at least one page replacement is configured.

```ts
adminUi: {
  nativeUi: {
    replacedPages: [
      {
        target: "order.create",
        path: "#/create-order",
        title: "Create Order (App)",
        sandboxPermissions: ["allow-modals"],
      },
    ],
  },
}
```

Supported targets are `"order.create"` and `"return.create"`. The Commerce instance must have an Admin UI SDK version whose native form catalog includes the chosen target. Return creation passes any available `order_id` and `customer_id` to the app route. Targets must be unique within `replacedPages`, and only one app can replace a given target on a Commerce instance.

Add a matching route and page for each `path` in the generated web source, following the same conventions as other view-based Admin UI extensions. The `useCustomerContext` and `useStoreContext` hooks from `@adobe/aio-commerce-lib-admin-ui/web` independently expose `customerId` and `storeId` from Commerce shared context. Each hook returns an error when its identifier is missing, null, or invalid, and guarantees a string identifier on success. Numeric host values are converted to strings; existing strings retain leading zeros.

##### Mass Actions

Mass actions are declared with an explicit `type` field that determines which variant applies:

- `type: "view"` — renders an iframe at the given `path` (optional `sandboxPermissions` and `allow` attributes).
- `type: "worker"` — invokes a runtime action specified by `runtimeAction` (optional `timeout`).

The `id` field is authored as a bare name (e.g. `"export-orders"`). The SDK serves the bare `id` as-is in the `app-config` response; the Commerce backend extension handles prefixing and collision resolution when rendering the final Admin UI configuration.

For worker mass actions, `generate` automatically adds the corresponding `workerProcess` entries to the `commerce/backend-ui/2` ext.config.yaml based on the `runtimeAction` fields. The `pre-app-build` hook keeps them in sync at build time.

```yaml
# src/commerce-backend-ui-2/ext.config.yaml (auto-generated by `generate`)
operations:
  view:
    - type: web
      impl: index.html
  workerProcess:
    - type: action
      impl: my-app/archive-orders
```

###### Field applicability by variant

| Field                | Common | `view` only | `worker` only |
| :------------------- | :----: | :---------: | :-----------: |
| `id`                 |   x    |             |               |
| `label`              |   x    |             |               |
| `title`              |   x    |             |               |
| `confirm`            |   x    |             |               |
| `notifications`      |   x    |             |               |
| `selectionLimit`     |   x    |             |               |
| `path`               |        |      x      |               |
| `sandboxPermissions` |        |      x      |               |
| `allow`              |        |      x      |               |
| `runtimeAction`      |        |             |       x       |
| `timeout`            |        |             |       x       |

The `view` and `worker` variants are strict: `path`/`sandboxPermissions`/`allow` on a `worker` action and `runtimeAction`/`timeout` on a `view` action are rejected at validation time.

When a mass action of `type: "view"` is present, the SDK automatically adds a `view` operation pointing at `index.html` to `ext.config.yaml`.

###### Field Reference:

Shared fields (both types):

- **id**: Required — stable action identifier served to Commerce as-is
- **label**: Required — action label rendered in the Admin UI
- **description**: Optional — human-readable summary exposed via `app-config` for installation tooling
- **title**: Optional — page title rendered in the iframe (view) or confirmation surface (worker)
- **confirm**: Optional — `{ title?, message? }` confirmation dialog shown before the action runs
- **notifications**: Optional — `{ success?, error? }` toast strings displayed after the action completes
- **selectionLimit**: Optional — positive number capping how many records may be selected at once
- **aclProtected**: Optional — boolean; when `true`, Commerce generates a per-app nested ACL resource for this mass action in the Adobe Commerce User Roles tree, so admins can grant or deny it per role; roles without the resource don't see the action and are blocked from invoking it. Derive the id with `getMassActionAclResourceId` from `@adobe/aio-commerce-lib-admin-ui/api`. See the [`@adobe/aio-commerce-lib-admin-ui` Permission Client documentation](../../aio-commerce-lib-admin-ui/docs/usage.md#permission-client).

`type: "view"` specific:

- **path**: Required — in-app iframe URL (e.g. `#/export-orders`)
- **sandboxPermissions**: Optional — non-empty array of one or more of `"allow-downloads"`, `"allow-modals"`, `"allow-popups"`
- **allow**: Optional — non-empty array of one or more of `"autoplay"`, `"microphone"`. Sets the iframe `allow` attribute.

`type: "worker"` specific:

- **runtimeAction**: Required — `<package>/<action>` path; the SDK registers it as a `workerProcess` operation automatically
- **timeout**: Optional — positive number (seconds)

##### Menu

Declare a single Commerce Admin menu entry for the application. Similarly to mass actions of `type: "view"`, when `adminUi.menu` is present the SDK automatically adds a `view` operation pointing at `index.html` to `ext.config.yaml`.

```javascript
adminUi: {
  menu: {
    id: "approval_dashboard",
    label: "Approval Dashboard",
    description: "Review and approve purchase requests from Commerce Admin.",
    parentMenu: "catalog",
    sandboxPermissions: ["allow-popups", "allow-downloads"],
    aclProtected: true,
  },
}
```

###### Field Reference:

- **id**: Required — app-local menu identifier; allowed characters: `a-z`, `A-Z`, `0-9`, `/`, `:`, `_`
- **label**: Required, non-empty string — menu label rendered in Commerce Admin
- **description**: Required, non-empty string — summary shown in installation and permission-review surfaces
- **pageTitle** (optional): non-empty string — page title for the menu entry
- **parentMenu** (optional): existing Commerce menu ID under which the app menu is attached; when omitted, a per-app section is generated automatically from the information in the `metadata`. Use the named constants from `@adobe/aio-commerce-lib-admin-ui/menu` instead of raw strings:

  ```typescript
  import { MENU_SALES } from "@adobe/aio-commerce-lib-admin-ui/menu";

  export default defineConfig({
    adminUi: {
      menu: {
        id: "approval_dashboard",
        label: "Approval Dashboard",
        description: "Review and approve purchase requests.",
        parentMenu: MENU_SALES,
      },
    },
  });
  ```

- **sandboxPermissions** (optional): array of iframe sandbox permissions; allowed values: `"allow-downloads"`, `"allow-modals"`, `"allow-popups"`
- **allow** (optional): array of iframe `allow` permissions; allowed values: `"autoplay"`, `"microphone"`
- **aclProtected** (optional): boolean — when `true`, Commerce auto-generates a per-app ACL resource id from `metadata.id` and registers it in the Adobe Commerce User Roles permission tree. Admins can then grant or deny access to the app's menu on a per-role basis; users without the resource see neither the menu item nor its content.

  The generated resource id follows the pattern `Magento_CommerceBackendUix::adminuisdk_app_<sanitized-id>`, where `<sanitized-id>` is `metadata.id` lowercased with non-alphanumeric characters replaced by `_`. Use `getAclResourceId` from `@adobe/aio-commerce-lib-admin-ui/api` to derive it programmatically, and `getAdminUiPermissionClient` to check access from your runtime actions. See the [`@adobe/aio-commerce-lib-admin-ui` Permission Client documentation](../../aio-commerce-lib-admin-ui/docs/usage.md#permission-client) for details.

  ```typescript
  import {
    getAclResourceId,
    getAdminUiPermissionClient,
  } from "@adobe/aio-commerce-lib-admin-ui/api";

  // Derive the resource id from metadata.id:
  getAclResourceId("acme-promotions");
  // → "Magento_CommerceBackendUix::adminuisdk_app_acme_promotions"

  // Check access in a runtime action:
  const client = getAdminUiPermissionClient({
    httpClient,
    appId: "acme-promotions",
  });
  const allowed = await client.check(); // uses appId to resolve the resource id
  ```

#### Custom ACL Resources

Declare standalone permissions under `adminUi.acl` that are not tied to any Admin UI element. Commerce renders them in the Admin User Roles tree so a merchant can grant or deny them; your app checks them at runtime (see `getCustomAclResourceId` in `@adobe/aio-commerce-lib-admin-ui`) to gate its own logic. Resources are flat leaves or one-level groups. Each resource has an `id` (lowercase letters, digits, `_`; unique per level) and a `label` (3–50 characters — the text shown in the User Roles tree).

```ts
adminUi: {
  acl: [
    { id: "reports", label: "Reports", children: [
      { id: "export", label: "Export" },
    ]},
    { id: "approve_refunds", label: "Approve Refunds" },
  ],
}
```

### CLI Commands

The library provides the following CLI commands:

```bash
# Initialize the project (recommended for first-time setup)
npx @adobe/aio-commerce-lib-app init

# Generate all artifacts (manifest + schema + runtime actions)
npx @adobe/aio-commerce-lib-app generate all

# Or generate individually:
npx @adobe/aio-commerce-lib-app generate manifest
npx @adobe/aio-commerce-lib-app generate actions
npx @adobe/aio-commerce-lib-app generate schema
```

##### Custom Installation Scripts:

When you run `generate actions`, the CLI automatically:

1. Reads your `app.commerce.config.*` file
2. Finds all custom installation scripts defined in `installation.customInstallationSteps`
3. Appends them to the generated `installation` action.
4. Adds any missing extension entries to `app.config.yaml` and `install.yaml`, keeping existing ones.

This ensures your installation action includes the latest script imports and configuration.

Generated installation actions use `defineCustomScriptsLoader` from `@adobe/aio-commerce-lib-app/actions/installation` for contextual types without requiring a separate TypeScript template.

The `#app.commerce.config` package import resolves to a generated JavaScript compatibility module. TypeScript configs are bundled into this module during generation, while JavaScript configs are re-exported. Generated Runtime actions therefore use the same stable import alias regardless of the source config format.

### Upgrading a Deployed App

Installing, upgrading and uninstalling all plan the operation and validate the plan before anything changes. An installed app upgrades from its installed version to the one declared in `metadata.version`.

An app installed with only business configuration never runs the install, so the SDK has no record of what it installed. When such an app adds a feature that needs installation (an event, a webhook, an admin UI or a custom installation step), the Commerce App Management Service sends `installedState: "business-config-only"` and `installedVersion` in the `POST /installation/plan` request. The SDK then plans an upgrade instead of an install. The plan's source version is `installedVersion`, and it compares the target config with the installed config minus the sections that need installation. Planning writes nothing. Starting the plan stores that config as the baseline snapshot, so the run is a normal upgrade and a failed run retries from it. The SDK ignores both fields when a baseline exists, and answers `409` with code `already-current` when `installedVersion` equals `metadata.version`.

> [!IMPORTANT]
>
> `metadata.id` identifies the installed application and cannot change during an upgrade. The SDK refuses to plan an upgrade that changes it. To use a different ID, uninstall the existing app and install it again.

#### Automatic vs. Manual Upgrades

`metadata.upgradeMode` controls what the `post-app-deploy` hook does with the upgrade it plans:

- **`auto`** (experimental): the hook starts the plan.
- **`manual`** (default): the plan stays pending for review.

> [!NOTE]
>
> `auto` is experimental and `upgradeMode` currently defaults to `manual` while automatic upgrade execution is stabilizing. This will change back to `auto` in a future release — if you want manual behavior permanently, set `upgradeMode: "manual"` explicitly now.

#### The `post-app-deploy` Hook

The generated `commerce/extensibility/1` extension wires a `post-app-deploy` hook automatically (alongside `pre-app-build`). After every `aio app deploy`, the hook plans an upgrade, so a redeploy of an installed app runs an upgrade check without any manual step. The hook never installs an app that is not installed yet. You must be logged in with `aio login`.

In CI there is no `aio login`. Authenticate with the workspace's OAuth Server-to-Server credential instead. The service authorizes it like a user, so the credential needs:

- The **I/O Management API** added to the workspace, so the service can read the project.
- Access to the linked Commerce instance. On SaaS, add the **Adobe Commerce as a Cloud Service API** to the credential and assign it a profile for the instance. On PaaS, the credential's technical account email must exist as an admin user in the instance, as described in the [`aio-commerce-lib-api` usage guide](../../aio-commerce-lib-api/docs/usage.md).

Without them the hook fails with `403 project-access-denied` or `403 commerce-access-denied`, and prints a hint for the missing access.

- In `auto` mode the hook prints the plan, starts the upgrade, and shows its status until the upgrade finishes. It prints the run id when the upgrade starts.
- In `manual` mode it reports that a plan was created but was not executed.

The hook runs after the deploy and cannot undo it, so its exit code only reports what the upgrade did.

If you press Ctrl-C or close the terminal while an upgrade runs, the upgrade keeps running. Check its result with `upgrade status`. On Ctrl-C the hook says whether a background watcher follows the upgrade and prints the command to check the run. The command uses the package manager of the project, for example `pnpm exec aio-commerce-lib-app upgrade status <run-id>` in a pnpm project. Set `DEBUG=1` to also print the path of the watcher log.

##### Exit codes

The hook exits with `0` when the upgrade succeeded, when it was skipped (see the no-op states below), or when the upgrade mode is `manual` and the plan is waiting. It exits with `1` when the upgrade failed, was refused because another operation is running, or could not be checked, for example because the service stayed unreachable.

##### Error output

When the Commerce App Management Service refuses or fails a request, the hook and `upgrade status` print the message and one line with the HTTP status, the code, and the method and path of the request. Set `DEBUG=1` to also print the full chain of causes with the stacks. Any other error is unexpected and prints with its stack.

#### Checking an upgrade run

Use `upgrade status` to check an upgrade run after the hook is gone, from the project directory:

```bash
# Check the latest upgrade run.
npx aio-commerce-lib-app upgrade status

# Check a specific run.
npx aio-commerce-lib-app upgrade status <run-id>
```

It exits with `0` when the run succeeded or is still running, and with `1` when the run failed or could not be read.

#### No-op Upgrade States

Some states are not actionable upgrades. The `post-app-deploy` hook treats them as a no-op rather than a failure:

- **`not-associated`**: the app is not associated with a Commerce instance.
- **`not-installed`**: the app is associated but not installed.
- **`already-current`**: the installed version already matches `metadata.version`.
- **`in-progress`**: another lifecycle operation of the app is already running.
- **`upgrade-conflict`**: another upgrade of the app is in progress, or an automatic upgrade planned a few minutes ago has not started yet. Try again in a few minutes.

Any other planning failure, for example configuration issues that block the upgrade, surfaces as an error.

#### Troubleshooting a Lifecycle Operation

Every install, upgrade and uninstall leaves a trail you can follow back when something goes wrong. Call `GET /installation` on the `app-management` package to read the status of the latest attempt, or add `attemptId=<id>` to read an earlier one.

Add `operation=install`, `operation=upgrade` or `operation=uninstall` to read only that operation. The status is then the latest attempt that ran it, and the answer is `204` when no attempt ran it. With `attemptId`, the attempt must have run the operation, or the answer is `404`.

Each attempt links to the rest of the trail:

- `previousAttemptId` and `previousPlanId` name the attempt and the plan it replaced.
- `plan` is the plan the attempt executes, in the same shape `POST /plan` returns for review: its versions, its `upgradeMode` (the `metadata.upgradeMode` of the target config for an upgrade, `null` otherwise), the operations to run per domain, the items each one changes, the `changes` per domain and the planning issues. Every domain has `changes`, empty when there are none. They list the items the target config adds, updates or removes compared with the installed config. They do not depend on the live state, so an item that is already live still appears. It is on every answer that carries an attempt, including the `attempt` of a `409` and of a failed run.
- `plan.source.snapshotId` names the snapshot the attempt started from (for an app installed with only business configuration, the baseline the app writes when the upgrade starts), and `result.snapshotId` the one a successful attempt produced. Snapshots live in the app's file storage under `lifecycle-app-state-snapshot`, and each one records the `attemptId` that produced it.
- `step` lists every step with its `status`, and `startedAt` and `completedAt` once it ran, so an expired attempt shows which step hung. A step that failed itself also has its own `error`, so you can read every failure when branches fail at the same time. `error` on the attempt is still the first failure.
- `activations.start` and `activations.execution` are the OpenWhisk activations that started and executed the attempt.

To read the logs of a failed attempt, pass its execution activation to the CLI:

```bash
aio rt activation logs <activations.execution>
```

The default log level shows each lifecycle transition with its ids, and an `error` line names the step that failed and its message. Set the `LOG_LEVEL` input of the action to `debug` to also log the progress of every step. Logs never include request params or configuration.

When an automatic upgrade fails, the `post-app-deploy` hook prints the run id and, when known, the execution activation id.

### Using the Configuration API

The library provides functions for reading, parsing, and validating app configurations. These are primarily used in build scripts and CLI tools.

Use `isTypeScriptConfig` to identify whether a resolved Commerce configuration path uses a supported TypeScript format:

```javascript
import {
  isTypeScriptConfig,
  resolveCommerceAppConfig,
} from "@adobe/aio-commerce-lib-app/config";

const configPath = await resolveCommerceAppConfig();
const usesTypeScript = configPath !== null && isTypeScriptConfig(configPath);
```

#### Reading Configuration in Scripts

Use `parseCommerceAppConfig` to read and validate the configuration file in your build scripts or CLI tools:

```javascript
import {
  hasBusinessConfigSchema,
  parseCommerceAppConfig,
} from "@adobe/aio-commerce-lib-app/config";

try {
  const config = await parseCommerceAppConfig();

  console.log(`App: ${config.metadata.displayName}`);
  console.log(`Version: ${config.metadata.version}`);

  // businessConfig is optional, so narrow with hasBusinessConfigSchema before
  // accessing its schema.
  if (hasBusinessConfigSchema(config)) {
    console.log(`Configuration fields: ${config.businessConfig.schema.length}`);
  }
} catch (error) {
  console.error("Configuration error:", error);
  process.exit(1);
}
```

#### Validating Configuration

You can validate configuration programmatically in your scripts:

```typescript
import {
  validateCommerceAppConfig,
  validateCommerceAppConfigDomain,
} from "@adobe/aio-commerce-lib-app/config";

try {
  // Validate the entire configuration
  const validatedConfig = validateCommerceAppConfig(myConfig);

  // Validate a specific domain (e.g., 'metadata', 'businessConfig')
  const validatedMetadata = validateCommerceAppConfigDomain(
    myConfig.metadata,
    "metadata",
  );

  console.log("Configuration is valid!");
} catch (error) {
  console.error("Validation failed:", error.message);
}
```

### Accessing the Associated Commerce Instance from Runtime Actions

After an app is associated with a Commerce instance via App Management, the SDK stores the Commerce base URL and deployment type (`saas` or `paas`) so any runtime action can retrieve them — without custom storage setup or threading parameters through every layer of the call stack.

Two helpers are exposed from the root entrypoint:

- `getCommerceClient(auth, fetchOptions?)` — returns a ready-to-use [`AdobeCommerceHttpClient`](../../aio-commerce-lib-api/docs/usage.md). Use this when you need to call the Commerce API. The base URL and flavor come from the stored association data; you supply the resolved IMS auth. App Management requires IMS, so this accepts only IMS auth: resolve params with `resolveImsAuthParams`, or pass an `ImsAuthProvider` built with `getImsAuthProvider` / `forwardImsAuthProvider` from [`@adobe/aio-commerce-lib-auth`](../../aio-commerce-lib-auth/docs/usage.md). The optional [`fetchOptions`](https://github.com/sindresorhus/ky#options) (ky's `Options`) are forwarded to the underlying client (e.g. `headers`, `timeout`, `retry`); see [Custom Fetch Options](../../aio-commerce-lib-api/docs/usage.md#custom-fetch-options).
- `getCommerceInstance()` — returns the raw `{ baseUrl, env }`. Use this when you only need the metadata (e.g. for logging or building a custom client).

Both helpers throw `AssociationRecordNotFoundError` if the app is not currently associated, was unassociated, or was associated by an older SDK that did not store this data. Re-associating the app resolves the error.

#### Primary pattern — get a ready-to-use client

```ts
import { getCommerceClient } from "@adobe/aio-commerce-lib-app";
import { resolveImsAuthParams } from "@adobe/aio-commerce-lib-auth";

export async function main(params) {
  const client = await getCommerceClient(resolveImsAuthParams(params));
  const products = await client.get("products").json();
}
```

#### Low-level pattern — get the raw instance data

```ts
import { getCommerceInstance } from "@adobe/aio-commerce-lib-app";

export async function main() {
  const instance = await getCommerceInstance();

  // instance.baseUrl — Commerce API base URL
  // instance.env     — "saas" | "paas"
}
```

#### Handling the unassociated state

If your action needs to gracefully handle the case where the app is not associated yet, wrap the call in `try/catch`:

```ts
import { badRequest, ok } from "@adobe/aio-commerce-lib-core/responses";
import {
  AssociationRecordNotFoundError,
  getCommerceClient,
} from "@adobe/aio-commerce-lib-app";
import { resolveImsAuthParams } from "@adobe/aio-commerce-lib-auth";

export async function main(params) {
  try {
    const client = await getCommerceClient(resolveImsAuthParams(params));
    return ok({ body: await client.get("products").json() });
  } catch (error) {
    if (error instanceof AssociationRecordNotFoundError) {
      return badRequest({
        body: { message: "App is not associated with a Commerce instance." },
      });
    }
    throw error;
  }
}
```

The data is managed automatically by the SDK during the app association lifecycle: a standalone `association` runtime action (always deployed alongside `app-config`) stores it on association and clears it on unassociation. Apps scaffolded with a version of the SDK that includes this feature have the `association` action wired in from the start — no extra setup beyond your normal deploy.

#### Enabling association in an existing app

Apps scaffolded before this feature was introduced do not have the `association` action yet. After upgrading `@adobe/aio-commerce-lib-app`, regenerate the runtime actions and redeploy so the `/association` endpoint exists:

```bash
npx @adobe/aio-commerce-lib-app generate actions
aio app deploy
```

A plain `aio app deploy` on its own does not add the action: the `pre-app-build` hook only regenerates actions already declared in `ext.config.yaml`. Only `generate actions` (or `generate all`) rebuilds the manifest to pick up newly added SDK actions. Until the app is redeployed with the endpoint, the App Management client skips the store call and the helpers throw `AssociationRecordNotFoundError`.

For an app that was already associated under the older SDK, re-associate it after redeploying so the store call runs and backfills the instance data — a redeploy alone does not populate data for an existing association.

### Emitting Configured Events from Runtime Actions

Runtime actions can publish a custom I/O Event by referencing the provider and event exactly as declared in the `eventing` section of `app.commerce.config.ts`. At installation time, the SDK writes each configured provider's I/O Events ID and event codes to system storage. `publishEvent` resolves those automatically by the given key and publishes the event.

`publishEvent(params)` takes:

- `client` — an [`AdobeIoEventsApiClient`](../../aio-commerce-lib-events/docs/usage.md) created with the IMS auth to use for the ingress call.
- `provider` — the `key` of an event provider declared in `app.commerce.config.ts`.
- `event` — the `name` of an event declared under that provider.
- `payload` — the event payload; any JSON object. The SDK wraps it in a CloudEvents 1.0 envelope before sending.

Given this configuration:

```ts
eventing: {
  external: [
    {
      provider: {
        key: "order-events",
        label: "Order Events",
        description: "Events related to order lifecycle",
      },
      events: [
        {
          name: "order.created",
          label: "Order Created",
          description: "Triggered when a new order is placed",
        },
      ],
    },
  ],
}
```

a runtime action emits the event like this:

```ts
import { publishEvent } from "@adobe/aio-commerce-lib-app";
import { createAdobeIoEventsApiClient } from "@adobe/aio-commerce-lib-events";
import { resolveImsAuthParams } from "@adobe/aio-commerce-lib-auth";

export async function main(params) {
  const client = createAdobeIoEventsApiClient({
    auth: resolveImsAuthParams(params),
  });

  await publishEvent({
    client,
    provider: "order-events",
    event: "order.created",
    payload: { orderId: "100000123", total: 149.99 },
  });
}
```

`publishEvent` validates the reference before sending and throws when it cannot be resolved. All three errors extend `PublishEventError`, so you can catch them individually or with a single clause:

- `EventsDataNotInitializedError` — no eventing metadata is in system storage. The app installation has not run, or ran with an older SDK. Re-run the installation to initialize it.
- `ProviderNotFoundError` — the `provider` key does not match any provider in the configuration.
- `EventNotFoundError` — the `event` name does not match any event under the given provider.

```ts
import {
  EventNotFoundError,
  EventsDataNotInitializedError,
  ProviderNotFoundError,
  PublishEventError,
  publishEvent,
} from "@adobe/aio-commerce-lib-app";

try {
  await publishEvent({ client, provider, event, payload });
} catch (error) {
  if (error instanceof PublishEventError) {
    // Handle any publish-event failure (or narrow with the specific subclasses).
  }
  throw error;
}
```

### Resolving an Event's I/O Events Code

`resolveIoEventCode(appId, eventName, providerType)` computes an event code matching the prefixing rules used at installation time (and that `publishEvent` sends). This is useful when a caller needs to know an event's code ahead of time, e.g. to match it against an incoming I/O Event.

- `appId` — the application's `metadata.id`, as declared in `app.commerce.config.ts`.
- `eventName` — the `name` of the event, as declared in `app.commerce.config.ts`.
- `providerType` — `"commerce"` or `"external"`, matching the section the event is declared under.

```ts
import { resolveIoEventCode } from "@adobe/aio-commerce-lib-app";

resolveIoEventCode("my-app", "observer.order_placed", "commerce");
// => "com.adobe.commerce.my_app.observer.order_placed"

resolveIoEventCode("my-app", "webhook.received", "external");
// => "my_app.webhook.received"
```

## Best Practices

1. **Use `defineConfig` for type safety** - Get autocompletion and type checking in your IDE

2. **Keep installation scripts focused** - Each custom installation script should do one thing well. Split complex setup into multiple scripts for better maintainability and error handling.

3. **Use descriptive names** - Choose clear, meaningful names for your installation steps (e.g., "Configure Webhooks" instead of "Setup Step 1").

4. **Handle errors gracefully** - Always wrap risky operations in try-catch blocks and provide meaningful error messages. Remember that throwing an error will fail the entire installation.

5. **Test your scripts** - Test installation scripts in a development environment before deploying to production. Consider creating test configurations with different scenarios.

6. **Keep scripts idempotent when possible** - If an installation is retried, your scripts should handle cases where resources may already exist.
