# `LoggerOptions`

Defined in: [actions/http/middleware/logger.ts:20](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/actions/http/middleware/logger.ts#L20)

## Extends

- `NonNullable`\<`AioLoggerOptions`\>

## Properties

### name?

```ts
name?: (ctx: BaseContext) => string;
```

Defined in: [actions/http/middleware/logger.ts:21](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/actions/http/middleware/logger.ts#L21)

#### Parameters

| Parameter | Type                                            |
| --------- | ----------------------------------------------- |
| `ctx`     | [`BaseContext`](../type-aliases/BaseContext.md) |

#### Returns

`string`
