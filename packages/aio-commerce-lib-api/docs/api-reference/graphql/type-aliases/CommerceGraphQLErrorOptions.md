# `CommerceGraphQLErrorOptions`

```ts
type CommerceGraphQLErrorOptions = CommerceSdkErrorOptions<{
  body: unknown;
  code: CommerceGraphQLErrorCode;
  data?: unknown;
  errors?: readonly GraphQLResponseError[];
  status: number;
}>;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:34

Defines the options of a [CommerceGraphQLError](../classes/CommerceGraphQLError.md).
