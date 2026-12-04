# `positiveNumberValueSchema()`

```ts
function positiveNumberValueSchema(name: string): SchemaWithPipe<readonly [NumberSchema<`Expected a number value for '${string}'`>, MinValueAction<number, 0, `The value of ${string} must be a non-negative number`>]>;
```

Defined in: [valibot/schemas.ts:47](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/valibot/schemas.ts#L47)

A schema for a positive number value (including zero).

## Parameters

| Parameter | Type     | Description                                  |
| --------- | -------- | -------------------------------------------- |
| `name`    | `string` | The name of the field this schema refers to. |

## Returns

`SchemaWithPipe`\<readonly \[`NumberSchema`\<`` `Expected a number value for '${string}'` ``\>, `MinValueAction`\<`number`, `0`, `` `The value of ${string} must be a non-negative number` ``\>\]\>
