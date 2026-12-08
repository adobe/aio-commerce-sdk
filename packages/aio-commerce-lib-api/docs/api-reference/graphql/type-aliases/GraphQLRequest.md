# `GraphQLRequest`

```ts
type GraphQLRequest = {
  operationName?: string;
  query: string;
  variables?: Record<string, unknown>;
};
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:68

Defines a GraphQL request, as the body of a GraphQL POST.

## Properties

### operationName?

```ts
operationName?: string;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:76

The operation to run, when the document has more than one.

---

### query

```ts
query: string;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:70

The GraphQL document.

---

### variables?

```ts
variables?: Record<string, unknown>;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:73

The values of the document's variables.
