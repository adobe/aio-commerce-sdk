# `KeyExtractor\<T\>`

```ts
type KeyExtractor<T> = (data: T) => string;
```

Defined in: [storage/types.ts:54](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/storage/types.ts#L54)

Function to extract a key from data.
Used when saving data without explicitly providing a key.

## Type Parameters

| Type Parameter                    |
| --------------------------------- |
| <a id="type-parameter-t"></a> `T` |

## Parameters

| Parameter | Type |
| --------- | ---- |
| `data`    | `T`  |

## Returns

`string`
