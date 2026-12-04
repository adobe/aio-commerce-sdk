# `HttpActionRouterOptions`

```ts
type HttpActionRouterOptions = {
  headers?: Record<string, string>;
};
```

Defined in: [actions/http/router.ts:37](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/actions/http/router.ts#L37)

Options for creating an [HttpActionRouter](../classes/HttpActionRouter.md).

## Properties

### headers?

```ts
headers?: Record<string, string>;
```

Defined in: [actions/http/router.ts:44](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/actions/http/router.ts#L44)

Headers added to every response the router produces: handler responses, validation
and handler errors, and the router's own 404 and 405 responses.

Headers set by a handler win over these defaults. Names are compared case-insensitively.
