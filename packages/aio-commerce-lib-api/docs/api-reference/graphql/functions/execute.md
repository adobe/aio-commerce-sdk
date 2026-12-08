# `execute()`

```ts
function execute(
   client: CommerceGraphQLClient, 
   request: GraphQLRequest, 
   options?: {
  signal?: AbortSignal;
}
): Promise<CommerceGraphQLResult>;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/client.ts:157

Sends a GraphQL request as a POST and reads its response. Ky's own errors, such as a network
failure or a timeout, are thrown as they are.

## Parameters

| Parameter         | Type                                                                | Description                                            |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------ |
| `client`          | [`CommerceGraphQLClient`](../type-aliases/CommerceGraphQLClient.md) | The client from [commerceGraphQL](commerceGraphQL.md). |
| `request`         | [`GraphQLRequest`](../type-aliases/GraphQLRequest.md)               | The document, its variables and the operation to run.  |
| `options?`        | \{ `signal?`: `AbortSignal`; \}                                     | `signal` aborts the request.                           |
| `options.signal?` | `AbortSignal`                                                       | -                                                      |

## Returns

`Promise`\<[`CommerceGraphQLResult`](../type-aliases/CommerceGraphQLResult.md)\>

`{ ok: true }` with the response's `data` and `extensions`, or `{ ok: false }` with a
[CommerceGraphQLError](../classes/CommerceGraphQLError.md) when the response has errors, is an HTTP error, or isn't a GraphQL
response.
