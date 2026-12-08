# `GraphQLResponseError`

```ts
type GraphQLResponseError = {
  extensions?: Record<string, unknown>;
  locations?: {
     column: number;
     line: number;
  }[];
  message: string;
  path?: (string | number)[];
};
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:80

Defines an error in a GraphQL response.

## Properties

### extensions?

```ts
extensions?: Record<string, unknown>;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:84

---

### locations?

```ts
locations?: {
  column: number;
  line: number;
}[];
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:82

#### column

```ts
column: number;
```

#### line

```ts
line: number;
```

---

### message

```ts
message: string;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:81

---

### path?

```ts
path?: (string | number)[];
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:83
