# `commerceGraphQL()`

```ts
function commerceGraphQL(config: CommerceGraphQLConfig): CommerceGraphQLClient;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/client.ts:68

Creates a client for one GraphQL API of a Commerce instance. The client is a value that
[execute](execute.md) sends requests with.

- SaaS, `endpoint: "storefront"` (the default): the storefront API, without credentials, which it rejects.
- SaaS, `endpoint: "admin"`: the Admin GraphQL API, with an IMS token.
- PaaS: the instance's GraphQL API, with IMS or integration credentials, or without.

## Parameters

| Parameter | Type                                                                | Description                                                                |
| --------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `config`  | [`CommerceGraphQLConfig`](../type-aliases/CommerceGraphQLConfig.md) | The instance, the API, the credentials, the store view and the Ky options. |

## Returns

[`CommerceGraphQLClient`](../type-aliases/CommerceGraphQLClient.md)

## Example

```ts
import { commerceGraphQL, execute } from "@adobe/aio-commerce-lib-api/graphql";

const commerce = commerceGraphQL({ flavor: "saas", baseUrl, store: "default" });
const result = await execute(commerce, { query: "{ storeConfig { store_code } }" });
```
