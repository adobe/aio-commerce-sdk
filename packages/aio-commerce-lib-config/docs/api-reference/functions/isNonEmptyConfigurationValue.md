# `isNonEmptyConfigurationValue()`

```ts
function isNonEmptyConfigurationValue(value: unknown): boolean;
```

Defined in: [modules/schema/utils.ts:63](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/schema/utils.ts#L63)

Whether a configuration value is non-empty. Empty strings, empty lists, `null`, and
`undefined` are empty; booleans, including `false`, are not.

## Parameters

| Parameter | Type      | Description                       |
| --------- | --------- | --------------------------------- |
| `value`   | `unknown` | The configuration value to check. |

## Returns

`boolean`
