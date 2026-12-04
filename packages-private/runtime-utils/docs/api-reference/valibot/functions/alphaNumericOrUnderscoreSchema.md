# `alphaNumericOrUnderscoreSchema()`

```ts
function alphaNumericOrUnderscoreSchema(name: string, casing?: Casing): SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, RegexAction<string, `Only alphanumeric characters and underscores are allowed in string value of "${string}"${string}`>]>;
```

Defined in: [valibot/schemas.ts:86](https://github.com/adobe/aio-commerce-sdk/blob/9a06c927b53b1a507c1a5ac81b290a6f07ee0a36/packages-private/runtime-utils/source/valibot/schemas.ts#L86)

A schema for a string that only contains alphanumeric characters and underscores.

## Parameters

| Parameter | Type     | Default value | Description                                         |
| --------- | -------- | ------------- | --------------------------------------------------- |
| `name`    | `string` | `undefined`   | The name of the field this schema refers to.        |
| `casing?` | `Casing` | `"any"`       | The allowed casing for the string (default: "any"). |

## Returns

`SchemaWithPipe`\<readonly \[`StringSchema`\<`` `Expected a string value for '${string}'` ``\>, `RegexAction`\<`string`, `` `Only alphanumeric characters and underscores are allowed in string value of "${string}"${string}` ``\>\]\>
