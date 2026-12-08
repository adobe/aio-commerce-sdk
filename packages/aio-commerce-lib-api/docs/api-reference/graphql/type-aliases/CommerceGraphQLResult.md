# `CommerceGraphQLResult`

```ts
type CommerceGraphQLResult = 
  | {
  data: unknown;
  extensions?: Record<string, unknown>;
  ok: true;
  status: number;
}
  | {
  error: CommerceGraphQLError;
  ok: false;
  status: number;
};
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/types.ts:88

Defines the result of a GraphQL request: its data, or the error that stopped it.

## Union Members

### Type Literal

```ts
{
  data: unknown;
  extensions?: Record<string, unknown>;
  ok: true;
  status: number;
}
```

#### data

```ts
data: unknown;
```

The `data` of the response.

#### extensions?

```ts
extensions?: Record<string, unknown>;
```

The `extensions` of the response, when it has any.

#### ok

```ts
ok: true;
```

#### status

```ts
status: number;
```

The HTTP status of the response.

---

### Type Literal

```ts
{
  error: CommerceGraphQLError;
  ok: false;
  status: number;
}
```

#### error

```ts
error: CommerceGraphQLError;
```

Why the request failed, with the response's errors, partial data and body.

#### ok

```ts
ok: false;
```

#### status

```ts
status: number;
```

The HTTP status of the response.
