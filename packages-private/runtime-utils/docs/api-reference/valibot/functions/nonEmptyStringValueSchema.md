# `nonEmptyStringValueSchema()`

```ts
function nonEmptyStringValueSchema(name: string): SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, NonEmptyAction<string, `The value of "${string}" must not be empty`>]>;
```

Defined in: [valibot/schemas.ts:66](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/valibot/schemas.ts#L66)

A schema for a non-empty string value.

## Parameters

| Parameter | Type     | Description                                  |
| --------- | -------- | -------------------------------------------- |
| `name`    | `string` | The name of the field this schema refers to. |

## Returns

`SchemaWithPipe`\<readonly \[`StringSchema`\<`` `Expected a string value for '${string}'` ``\>, `NonEmptyAction`\<`string`, `` `The value of "${string}" must not be empty` ``\>\]\>
