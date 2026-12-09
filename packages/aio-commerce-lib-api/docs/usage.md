# `@adobe/aio-commerce-lib-api` Documentation

## Overview

The `@adobe/aio-commerce-lib-api` package provides:

- **HTTP Clients**: Pre-configured Ky-based HTTP clients for Adobe Commerce and Adobe I/O Events
- **API Client Builder**: A flexible system for binding API functions to HTTP clients
- **GraphQL Client**: `AdobeCommerceGraphQLClient`, for the GraphQL APIs of a Commerce instance
- **Search Criteria**: A serializer for the `searchCriteria` query parameters used by Commerce REST list endpoints
- **Authentication Support**: Built-in integration with `@adobe/aio-commerce-lib-auth` for both IMS and OAuth authentication
- **Transformation Utilities**: Response transformation hooks for data normalization
- **Type Safety**: Full TypeScript support with comprehensive type definitions

## Reference

See the [API Reference](api-reference/README.md) for more details.

## How to use

### Creating HTTP Clients

#### Adobe Commerce HTTP Client (SaaS)

```typescript
import { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";

const commerceClient = new AdobeCommerceHttpClient({
  config: {
    baseUrl: "https://api.commerce.adobe.com",
    flavor: "saas",
  },

  auth: {
    // IMS auth params
    clientId: "your-client-id",
    clientSecrets: ["your-client-secret"],
    technicalAccountId: "your-technical-account-id",
    technicalAccountEmail: "your-technical-account-email",
    imsOrgId: "your-ims-org-id",
  },
});
```

#### Adobe Commerce HTTP Client (PaaS)

PaaS supports both IMS and Integration authentication:

**With Integration Auth:**

```typescript
import { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";

const commerceClient = new AdobeCommerceHttpClient({
  config: {
    baseUrl: "https://your-commerce-instance.com",
    flavor: "paas",
  },

  auth: {
    // Integration auth params
    accessToken: "your-access-token",
    accessTokenSecret: "your-access-token-secret",
    consumerKey: "your-consumer-key",
    consumerSecret: "your-consumer-secret",
  },
});
```

**With IMS Auth:**

> [!IMPORTANT]
>
> Using IMS authentication with PaaS requires a one-time manual setup in the Commerce Admin. The S2S token issued for your technical account is treated as a user token, so the technical account must exist as an admin user with the appropriate permissions.
>
> To set this up, follow the [Admin User Creation Guide](https://experienceleague.adobe.com/en/docs/commerce-admin/systems/user-accounts/permissions-users-all#create-a-user). In the Email field, enter the technical account email from the OAuth Server-to-Server credential in your Adobe Developer Console workspace (format: `<technical-account>@techacct.adobe.com`). It must match exactly. On the User Role tab, assign the **Integrations** role.

```typescript
const commerceClient = new AdobeCommerceHttpClient({
  config: {
    baseUrl: "https://your-commerce-instance.com",
    flavor: "paas",
  },

  auth: {
    // IMS auth params
    clientId: "your-client-id",
    clientSecrets: ["your-client-secret"],
    technicalAccountId: "your-technical-account-id",
    technicalAccountEmail: "your-technical-account-email",
    imsOrgId: "your-ims-org-id",
  },
});
```

Request paths are relative to the client's `url`: `<baseUrl>/rest/<storeViewCode>/V1/` on PaaS, and `<baseUrl>/V1/` on SaaS, where the store view goes in the `Store` header. `commerceClient.get("products/MB01")` sends the same request on either flavor.

#### Adobe I/O Events HTTP Client

```typescript
import { AdobeIoEventsHttpClient } from "@adobe/aio-commerce-lib-api";

const ioEventsClient = new AdobeIoEventsHttpClient({
  auth: {
    // IMS auth params
    clientId: "your-client-id",
    clientSecrets: ["your-client-secret"],
    technicalAccountId: "your-technical-account-id",
    technicalAccountEmail: "your-technical-account-email",
    imsOrgId: "your-ims-org-id",
  },
  config: {
    baseUrl: "https://api.adobe.io/events", // optional, this is the default
  },
});
```

### Resolving Client Parameters from Runtime Actions

For App Builder runtime actions, you can use `resolveCommerceHttpClientParams` to automatically resolve client parameters from action inputs:

**Example: SaaS with IMS Auth**

> [!IMPORTANT]
>
> The `include-ims-credentials` annotation injects the workspace OAuth Server-to-Server credentials into the action at runtime. Manually wiring the `AIO_COMMERCE_AUTH_IMS_*` inputs is deprecated.

```diff
# app.config.yaml
 actions:
   my-action:
     function: src/actions/my-action/index.js
     inputs:
       AIO_COMMERCE_API_BASE_URL: $AIO_COMMERCE_API_BASE_URL # e.g., https://api.commerce.adobe.com/tenant
-      AIO_COMMERCE_AUTH_IMS_CLIENT_ID: $AIO_COMMERCE_AUTH_IMS_CLIENT_ID
-      AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS: $AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS
-      AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID: $AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID
-      AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL: $AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL
-      AIO_COMMERCE_AUTH_IMS_ORG_ID: $AIO_COMMERCE_AUTH_IMS_ORG_ID
-      AIO_COMMERCE_AUTH_IMS_SCOPES: $AIO_COMMERCE_AUTH_IMS_SCOPES
+    annotations:
+      include-ims-credentials: true
```

```typescript
// src/actions/my-action/index.js
import {
  resolveCommerceHttpClientParams,
  AdobeCommerceHttpClient,
} from "@adobe/aio-commerce-lib-api/commerce";

export const main = async function (params) {
  const clientParams = resolveCommerceHttpClientParams(params);
  // Resolves to: { config: { flavor: "saas", baseUrl: "..." }, auth: { ... ImsAuthParams } }

  const client = new AdobeCommerceHttpClient(clientParams);
  return await client.get("products").json();
};
```

**Example: PaaS with Integration Auth**

```yaml
# app.config.yaml
actions:
  my-action:
    function: src/actions/my-action/index.js
    inputs:
      AIO_COMMERCE_API_BASE_URL: $AIO_COMMERCE_API_BASE_URL # e.g., https://my-store.com

      # For Integration auth:
      AIO_COMMERCE_AUTH_INTEGRATION_CONSUMER_KEY: $AIO_COMMERCE_AUTH_INTEGRATION_CONSUMER_KEY
      AIO_COMMERCE_AUTH_INTEGRATION_CONSUMER_SECRET: $AIO_COMMERCE_AUTH_INTEGRATION_CONSUMER_SECRET
      AIO_COMMERCE_AUTH_INTEGRATION_ACCESS_TOKEN: $AIO_COMMERCE_AUTH_INTEGRATION_ACCESS_TOKEN
      AIO_COMMERCE_AUTH_INTEGRATION_ACCESS_TOKEN_SECRET: $AIO_COMMERCE_AUTH_INTEGRATION_ACCESS_TOKEN_SECRET
      # Or use IMS auth params instead (same as SaaS example above)
```

```typescript
// src/actions/my-action/index.js
import {
  resolveCommerceHttpClientParams,
  AdobeCommerceHttpClient,
} from "@adobe/aio-commerce-lib-api/commerce";

export const main = async function (params) {
  const clientParams = resolveCommerceHttpClientParams(params);
  // Resolves to: { config: { flavor: "paas", baseUrl: "..." }, auth: { ... IntegrationAuthParams } }

  const client = new AdobeCommerceHttpClient(clientParams);
  return await client.get("rest/V1/products").json();
};
```

The resolver automatically detects flavor from the URL and auth type from the provided parameters. Define actual values in your `.env` file.

### Creating API Clients

The `ApiClient` class allows you to bind API functions to HTTP clients, creating a clean interface for your API operations:

```typescript
import {
  ApiClient,
  AdobeCommerceHttpClient,
} from "@adobe/aio-commerce-lib-api";

const getProduct = async (client: AdobeCommerceHttpClient, sku: string) => {
  return client.get(`products/${sku}`).json();
};

const updateProduct = async (
  client: AdobeCommerceHttpClient,
  sku: string,
  data: ProductData,
) => {
  return client.put(`products/${sku}`, { json: data }).json();
};

// Create the API client
const commerceHttpClient = new AdobeCommerceHttpClient({/* ... */});

const commerceApiClient = ApiClient.create(commerceHttpClient, {
  getProduct,
  updateProduct,
});

// Use the API client
const product = await commerceApiClient.getProduct("test-sku");
const updated = await commerceApiClient.updateProduct("test-sku", {
  name: "Updated Product",
});
```

### Sending GraphQL Requests

`AdobeCommerceGraphQLClient` is a client for one GraphQL API of a Commerce instance, and its `execute` method sends a request.

```typescript
import { AdobeCommerceGraphQLClient } from "@adobe/aio-commerce-lib-api";

// The storefront API of a SaaS instance, which takes no credentials.
const storefront = new AdobeCommerceGraphQLClient({
  flavor: "saas",
  baseUrl: "https://na1.api.commerce.adobe.com/<tenant-id>",
  store: "default",
});

const result = await storefront.execute({
  query: "query Product($sku: String!) { products(filter: { sku: { eq: $sku } }) { items { name } } }",
  variables: { sku: "MB01" },
});

if (result.ok) {
  console.log(result.data);
} else {
  console.error(result.error.code, result.error.errors);
}
```

Each flavor and API takes its own URL and credentials:

| Configuration | URL | Credentials |
| --- | --- | --- |
| `flavor: "saas"` (storefront, the default) | `<baseUrl>/graphql` | None; the storefront API rejects IMS tokens |
| `flavor: "saas", endpoint: "admin"` | `<baseUrl>/admin/graphql` | `auth`, an IMS provider or IMS params |
| `flavor: "paas"` | `<baseUrl>/graphql` | `auth` when given, IMS or integration |

`store` sets the `Store` header, and `fetchOptions` extends the Ky instance, as for the HTTP clients. `url` is the URL the client sends its requests to.

`execute` sends the request as a POST and resolves to `{ ok: true, status, data, extensions }`, or to `{ ok: false, status, error }` with a `CommerceGraphQLError`. A network failure or a timeout throws Ky's error. The error's `code` tells what failed:

- `UNAUTHENTICATED`, `UNAUTHORIZED`, `INVALID_INPUT`, `NOT_FOUND`, `ALREADY_EXISTS` or `UNKNOWN`: the response has GraphQL errors, and the code comes from the `category` extension of the first one, which PaaS sends, else from its `code` or its `classification` extension, which SaaS services send. `errors` holds them all and `data` the partial data.
- `HTTP`: an HTTP error without a GraphQL response.
- `INVALID_RESPONSE`: a successful answer that isn't a GraphQL response, such as a login page.

`status` is the response's HTTP status, and `body` its JSON, or its text when it isn't JSON.

### Building Search Criteria

Commerce REST list endpoints (`products`, `orders`, `customers/search`, and so on) are queried with the `searchCriteria[...]` query parameters. Rather than assembling those by hand, describe the query and let the SDK serialize it.

Pass the query to `buildSearchCriteria()` and hand the result to `searchParams`:

```typescript
import { buildSearchCriteria } from "@adobe/aio-commerce-lib-api";

const searchParams = buildSearchCriteria({
  filterGroups: [
    // status is 1 OR status is 2...
    [
      { field: "status", value: 1 },
      { field: "status", value: 2 },
    ],
    // ...AND created on or after 2026-01-01
    [{ field: "created_at", value: "2026-01-01", conditionType: "gteq" }],
  ],
  sortOrders: [{ field: "created_at", direction: "DESC" }],
  pageSize: 50,
  currentPage: 1,
});

const { items, total_count } = await commerceClient
  .get("products", { searchParams })
  .json();
```

Because the query is plain data, it can also be assembled conditionally:

```typescript
import {
  buildSearchCriteria,
  type SearchFilter,
} from "@adobe/aio-commerce-lib-api";

const filterGroups: SearchFilter[][] = [];
if (sku) {
  filterGroups.push([{ field: "sku", value: sku }]);
}
if (since) {
  filterGroups.push([
    { field: "created_at", value: since, conditionType: "gteq" },
  ]);
}

const searchParams = buildSearchCriteria({ filterGroups, pageSize: 100 });
await commerceClient.get("products", { searchParams }).json();
```

#### Filter groups: AND vs OR

This is the part of the Commerce convention that is easiest to get wrong, and the nesting of `filterGroups` is what encodes it. Filters **within** a group are OR-ed; **separate** groups are AND-ed:

| `filterGroups`  | Semantics        |
| --------------- | ---------------- |
| `[[a], [b]]`    | `a AND b`        |
| `[[a, b]]`      | `a OR b`         |
| `[[a, b], [c]]` | `(a OR b) AND c` |

So a filter that must hold goes in a group of its own, while alternatives share one group:

```typescript
// (status = 1 OR status = 2) AND created_at >= 2026-01-01
{
  filterGroups: [
    [
      { field: "status", value: 1 },
      { field: "status", value: 2 },
    ],
    [{ field: "created_at", value: "2026-01-01", conditionType: "gteq" }],
  ];
}
```

Empty groups are dropped, so a conditionally-built `filterGroups` cannot produce a group Commerce would reject.

#### Condition types

`conditionType` defaults to `eq`. The supported conditions are `eq`, `neq`, `like`, `nlike`, `in`, `nin`, `gt`, `gteq`, `lt`, `lteq`, `from`, `to`, `finset`, `nfinset`, `regexp`, `seq`, `sneq`, `null` and `notnull`.

Three conditions Commerce will accept are deliberately excluded, because each one silently misbehaves over REST rather than returning an error:

| Excluded | Why | Use instead |
| --- | --- | --- |
| `moreq` | Listed in Adobe's condition type table, but no Commerce condition map implements it. It falls through to `eq` and returns wrong rows. | `gteq` |
| `fulltext` | An admin grid condition type. A REST request only reaches it via a fallback that rewrites it to `like` with the value wrapped in wildcards, despite the name implying relevance ranking. | `like` with explicit `%` |
| `ntoa` | Matches `INET_NTOA(field)`, needing an IPv4 address stored as an integer. No core table does that, and on a varchar column such as `sales_order.remote_ip` it matches nothing at all. | `like` or `eq` on the raw value |

A few behaviours worth knowing:

- **`in` / `nin`** accept an array, which is comma-joined for you. Commerce has no way to escape a comma inside such a list, so values containing commas cannot be expressed.

  ```typescript
  { field: "entity_id", value: [1, 2, 3], conditionType: "in" }
  ```

- **`null` / `notnull`** ignore the value at the SQL level, so it is optional — but any value you do supply is forwarded, and on a **non-static EAV attribute** that matters. Commerce only switches the attribute join to `LEFT` when a `null` filter arrives carrying a value; without one the `INNER` join cannot match entities that have no value row, which is usually what is wanted. When filtering an EAV attribute for nullness, pass a value:

  ```typescript
  {
    field: "my_custom_attribute",
    value: 1, // ignored by the SQL, but forces the LEFT join
    conditionType: "null",
  }
  ```

- **`like` / `nlike`** require you to supply the SQL wildcards yourself — they are not added automatically, so that exact matches stay expressible.

  ```typescript
  { field: "name", value: "%shirt%", conditionType: "like" }
  ```

- **`seq` / `sneq`** compare strings, but Commerce rewrites them to a null check when the value is an empty string: `seq` becomes `IS NULL` and `sneq` becomes `IS NOT NULL`. With a non-empty value they behave as `eq` and `neq`. This makes them useful for a value that may legitimately be blank.

- **Booleans** serialize to `1` / `0`, matching how Commerce stores boolean attributes.

#### Reusing a base query

A `SearchCriteria` is inert until it is serialized, so a base query can be declared once and specialized per call with a spread:

```typescript
import {
  buildSearchCriteria,
  type SearchCriteria,
} from "@adobe/aio-commerce-lib-api";

const recent = {
  filterGroups: [
    [{ field: "created_at", value: since, conditionType: "gteq" }],
  ],
  sortOrders: [{ field: "created_at", direction: "DESC" }],
} satisfies SearchCriteria;

const page1 = buildSearchCriteria({ ...recent, pageSize: 50, currentPage: 1 });
const page2 = buildSearchCriteria({ ...recent, pageSize: 50, currentPage: 2 });
```

To extend the base rather than override it, spread the arrays too — `filterGroups: [...recent.filterGroups, [{ field: "sku", value: sku }]]`.

#### Combining with other query parameters

Endpoints can take search criteria alongside unrelated query parameters. For example, the universal [`fields`](https://developer.adobe.com/commerce/webapi/rest/use-rest/retrieve-filtered-responses/) parameter can be used on any endpoint to trim the response.

Use `buildSearchCriteriaRecord()` and spread it:

```typescript
await commerceClient.get("products", {
  searchParams: {
    ...buildSearchCriteriaRecord({
      filterGroups: [[{ field: "sku", value: "24-MB01" }]],
    }),
    fields: "items[sku,name]",
  },
});
```

Or set additional parameters on the `URLSearchParams`, which is mutable:

```typescript
const searchParams = buildSearchCriteria({
  filterGroups: [[{ field: "sku", value: "24-MB01" }]],
});

searchParams.set("fields", "items[sku,name]");

await commerceClient.get("products", { searchParams });
```

> [!NOTE]
>
> Serialization is faithful to whatever you describe; it does not check that a field exists or that the endpoint you are calling supports search criteria. Invalid criteria surface as a Commerce `400`, which [`unwrapHttpError`](#unwrapping-http-errors) will make readable.

### Forwarding IMS Authentication

When your action receives a pre-existing IMS token (e.g., from an upstream service or API Gateway), you can forward it to downstream API calls using the `tryForwardAuthProvider` option:

```yaml
# app.config.yaml
actions:
  my-action:
    function: src/actions/my-action/index.js
    inputs:
      AIO_COMMERCE_API_BASE_URL: $AIO_COMMERCE_API_BASE_URL
      AIO_COMMERCE_AUTH_IMS_TOKEN: $AIO_COMMERCE_AUTH_IMS_TOKEN # Pre-existing token
      AIO_COMMERCE_AUTH_IMS_API_KEY: $AIO_COMMERCE_AUTH_IMS_API_KEY # Optional
```

```typescript
// src/actions/my-action/index.js
import {
  resolveCommerceHttpClientParams,
  AdobeCommerceHttpClient,
} from "@adobe/aio-commerce-lib-api/commerce";

export const main = async function (params) {
  // Use tryForwardAuthProvider to forward the pre-existing token
  const clientParams = resolveCommerceHttpClientParams(params, {
    tryForwardAuthProvider: true,
  });
  const client = new AdobeCommerceHttpClient(clientParams);

  return await client.get("products").json();
};
```

When `tryForwardAuthProvider: true` is set, the resolver will use `forwardImsAuthProvider` from `@adobe/aio-commerce-lib-auth` to detect credentials from:

1. **Params token** - `AIO_COMMERCE_AUTH_IMS_TOKEN` (and optionally `AIO_COMMERCE_AUTH_IMS_API_KEY`)
2. **HTTP headers** - `Authorization` header in `__ow_headers`

This is useful for:

- **Proxy patterns**: When your action acts as a proxy and needs to forward the caller's credentials
- **Token injection**: When tokens are injected by an API Gateway or upstream service
- **Testing**: When you want to use a specific token without full IMS configuration

The same pattern works for I/O Events:

```typescript
import {
  resolveIoEventsHttpClientParams,
  AdobeIoEventsHttpClient,
} from "@adobe/aio-commerce-lib-api/io-events";

export const main = async function (params) {
  const clientParams = resolveIoEventsHttpClientParams(params, {
    tryForwardAuthProvider: true,
  });
  const client = new AdobeIoEventsHttpClient(clientParams);

  return await client.get("events").json();
};
```

> [!NOTE]
>
> By default (`tryForwardAuthProvider: false`), the resolver uses `resolveAuthParams` which requires full IMS or Integration auth parameters. Set `tryForwardAuthProvider: true` explicitly when you want to forward pre-existing tokens.

### Custom Auth Providers

You can also use pre-initialized auth providers:

```typescript
import { getImsAuthProvider } from "@adobe/aio-commerce-lib-auth";

const authProvider = getImsAuthProvider({
  clientId: "...",
  clientSecrets: ["..."],
  // ...
});

const client = new AdobeIoEventsHttpClient({
  auth: authProvider, // Use the provider directly
});
```

### Unwrapping HTTP Errors

When a request fails with a non-2xx status, `ky` throws an `HTTPError` whose `message` looks like `Request failed with status code 400: POST https://.../adminuisdk/extension`. The actual reason from the API lives in the response body, which ky has already read into `error.data`.

`unwrapHttpError` returns a human-readable string that includes the HTTP status and the message extracted from the response body. For non-`HTTPError` inputs it falls back to `error.message` (for `Error` instances) or `String(error)`.

It probes the response body in this order: `body.message` → `body.error` (string) → `body.error.message` → `body.errors[0].message` → raw text. When `body.message` comes with a `parameters` array (the Commerce convention), `%1`, `%2`, ... placeholders are interpolated with the corresponding values.

```typescript
import { unwrapHttpError } from "@adobe/aio-commerce-lib-api/utils";

try {
  await commerceClient.delete(`adminuisdk/extension/${workspace}/${name}`);
} catch (error) {
  const message = await unwrapHttpError(error);
  // e.g. 'HTTP 404 Not Found — Extension "foo" does not exist'
  logger.warn(
    `Failed to unregister extension: ${message}. Continuing uninstall.`,
  );
}
```

Commerce's parameterized-message shape is handled automatically:

```jsonc
// Response body
{
  "message": "The event provider id \"%1\" is not configured. Configured: [%2]",
  "parameters": ["918d1e28-bc6c-4303-8a3e-827b42b30795", "abc, xyz"],
}
```

```
HTTP 400 Bad Request — The event provider id "918d1e28-bc6c-4303-8a3e-827b42b30795" is not configured. Configured: [abc, xyz]
```

### Advanced Usage

#### Extending HTTP Clients

HTTP clients can be extended with additional options:

```typescript
const extendedClient = commerceClient.extend({
  headers: {
    "X-Custom-Header": "value",
  },
  retry: {
    limit: 5,
    methods: ["get", "post"],
  },
});
```

#### Custom Fetch Options

You can provide custom fetch options when creating HTTP clients:

```typescript
const client = new AdobeCommerceHttpClient({
  config: {/* ... */},
  auth: {/* ... */},
  fetchOptions: {
    timeout: 30000, // 30 seconds
    headers: {
      "X-Custom-Header": "value",
    },
    hooks: {
      beforeRequest: [
        ({ request }) => {
          console.log("Making request to:", request.url);
        },
      ],
    },
  },
});
```
