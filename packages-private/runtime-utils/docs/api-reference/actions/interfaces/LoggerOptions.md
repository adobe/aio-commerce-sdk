# `LoggerOptions`

Defined in: [actions/http/middleware/logger.ts:20](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/actions/http/middleware/logger.ts#L20)

## Extends

- `NonNullable`\<`AioLoggerOptions`\>

## Properties

### name?

```ts
name?: (ctx: BaseContext) => string;
```

Defined in: [actions/http/middleware/logger.ts:21](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/actions/http/middleware/logger.ts#L21)

#### Parameters

| Parameter | Type                                            |
| --------- | ----------------------------------------------- |
| `ctx`     | [`BaseContext`](../type-aliases/BaseContext.md) |

#### Returns

`string`
