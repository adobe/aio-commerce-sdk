# `CommerceGraphQLErrorCode`

```ts
type CommerceGraphQLErrorCode = 
  | "UNAUTHENTICATED"
  | "UNAUTHORIZED"
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "ALREADY_EXISTS"
  | "UNKNOWN"
  | "HTTP"
  | "INVALID_RESPONSE";
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:23

Defines why a Commerce GraphQL request failed. A GraphQL error takes its code from the `category`
extension of the response's first error. `HTTP` is an HTTP error without a GraphQL response, and
`INVALID_RESPONSE` a successful answer that isn't a GraphQL response, such as a login page.
