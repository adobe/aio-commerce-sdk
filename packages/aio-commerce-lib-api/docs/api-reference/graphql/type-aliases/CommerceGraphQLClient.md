# `CommerceGraphQLClient`

```ts
type CommerceGraphQLClient = {
  http: KyInstance;
  url: string;
};
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:59

Defines a client for one GraphQL API of a Commerce instance.

## Properties

### http

```ts
readonly http: KyInstance;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:64

The Ky instance that sends the requests, with the credentials and the `Store` header.

---

### url

```ts
readonly url: string;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:61

The URL the client sends its requests to.
