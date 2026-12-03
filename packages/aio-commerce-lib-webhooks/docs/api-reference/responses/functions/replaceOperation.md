# `replaceOperation()`

```ts
function replaceOperation<TValue = unknown>(
   path: string, 
   value: TValue, 
   instance?: string
): ReplaceOperation<TValue>;
```

Defined in: [responses/operations/presets.ts:101](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-webhooks/source/responses/operations/presets.ts#L101)

Creates a replace operation response
Causes Commerce to replace a value in triggered event arguments for the provided path.

## Type Parameters

| Type Parameter                              | Default type | Description                       |
| ------------------------------------------- | ------------ | --------------------------------- |
| <a id="type-parameter-tvalue"></a> `TValue` | `unknown`    | The type of the replacement value |

## Parameters

| Parameter   | Type     | Description                                |
| ----------- | -------- | ------------------------------------------ |
| `path`      | `string` | Path at which the value should be replaced |
| `value`     | `TValue` | Replacement value                          |
| `instance?` | `string` | Optional DataObject class name             |

## Returns

[`ReplaceOperation`](../type-aliases/ReplaceOperation.md)\<`TValue`\>

## Example

```typescript
return replaceOperation("result/shipping_methods/shipping_method_one/amount", 6);
```
