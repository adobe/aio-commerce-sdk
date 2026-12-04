# `parseOrThrow()`

```ts
function parseOrThrow<TSchema extends BaseSchema<unknown, unknown, BaseIssue<unknown>>>(
   schema: TSchema, 
   input: unknown, 
   message?: string
): InferOutput<TSchema>;
```

Defined in: [valibot/utils.ts:24](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/valibot/utils.ts#L24)

Parses the input using the provided schema and throws a [CommerceSdkValidationError](https://github.com/adobe/aio-commerce-sdk/blob/main/packages/aio-commerce-lib-core/docs/api-reference/classes/CommerceSdkValidationError.md) error if the input is invalid.

## Type Parameters

| Type Parameter                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------- |
| <a id="type-parameter-tschema"></a> `TSchema` _extends_ `BaseSchema`\<`unknown`, `unknown`, `BaseIssue`\<`unknown`\>\> |

## Parameters

| Parameter  | Type      | Description                                             |
| ---------- | --------- | ------------------------------------------------------- |
| `schema`   | `TSchema` | The schema to use for parsing.                          |
| `input`    | `unknown` | The input to parse.                                     |
| `message?` | `string`  | Optional custom error message for the validation error. |

## Returns

`InferOutput`\<`TSchema`\>
