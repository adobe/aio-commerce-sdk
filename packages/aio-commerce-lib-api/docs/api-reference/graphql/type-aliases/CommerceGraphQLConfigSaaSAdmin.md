# `CommerceGraphQLConfigSaaSAdmin`

```ts
type CommerceGraphQLConfigSaaSAdmin = CommerceGraphQLConfigBase & {
  auth:   | ImsAuthProvider
     | ImsAuthParamsWithOptionalScopes;
  endpoint: "admin";
  flavor: "saas";
};
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:39

Defines the configuration of a client for the Admin GraphQL API of a SaaS instance, which takes an IMS token.

## Type Declaration

### auth

```ts
auth: 
  | ImsAuthProvider
  | ImsAuthParamsWithOptionalScopes;
```

### endpoint

```ts
endpoint: "admin";
```

### flavor

```ts
flavor: "saas";
```
