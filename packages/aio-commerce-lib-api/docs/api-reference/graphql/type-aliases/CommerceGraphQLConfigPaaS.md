# `CommerceGraphQLConfigPaaS`

```ts
type CommerceGraphQLConfigPaaS = CommerceGraphQLConfigBase & {
  auth?: PaaSClientParams["auth"];
  endpoint?: "storefront";
  flavor: "paas";
};
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:46

Defines the configuration of a client for the GraphQL API of a PaaS instance, with credentials or without.

## Type Declaration

### auth?

```ts
auth?: PaaSClientParams["auth"];
```

### endpoint?

```ts
endpoint?: "storefront";
```

### flavor

```ts
flavor: "paas";
```
