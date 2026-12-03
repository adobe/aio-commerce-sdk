# `filterConfigurationFields()`

```ts
function filterConfigurationFields(
   predicate: (field: BusinessConfigSchemaField, value: string | boolean | string[] | undefined) => boolean, 
   selector?: SelectorBy, 
   options?: OperationOptions
): Promise<BusinessConfigSchemaField[]>;
```

Defined in: [config-manager.ts:118](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/config-manager.ts#L118)

Returns the schema fields for which `predicate` holds. The predicate receives each field
and its effective value in the selected scope, including inherited values and schema
defaults. Password values are passed encrypted.

## Parameters

| Parameter   | Type                                                                                                                                                             | Description                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `predicate` | (`field`: [`BusinessConfigSchemaField`](../type-aliases/BusinessConfigSchemaField.md), `value`: `string` \| `boolean` \| `string`[] \| `undefined`) => `boolean` | Called with each field and its effective value.          |
| `selector?` | [`SelectorBy`](../type-aliases/SelectorBy.md)                                                                                                                    | Scope to read values from. Defaults to the global scope. |
| `options?`  | [`OperationOptions`](../type-aliases/OperationOptions.md)                                                                                                        | Optional cache settings.                                 |

## Returns

`Promise`\<[`BusinessConfigSchemaField`](../type-aliases/BusinessConfigSchemaField.md)[]\>

## Example

```typescript
const withoutValue = await filterConfigurationFields(
  (_field, value) => !isNonEmptyConfigurationValue(value),
);
const websiteWithoutValue = await filterConfigurationFields(
  (_field, value) => !isNonEmptyConfigurationValue(value),
  byCodeAndLevel("base", "website"),
);
```
