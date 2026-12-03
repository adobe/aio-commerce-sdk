# `BusinessConfigSchemaListOption`

```ts
type BusinessConfigSchemaListOption = Extract<BusinessConfigSchemaField, {
  type: "list";
}>["options"][number];
```

Defined in: [modules/schema/types.ts:34](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/schema/types.ts#L34)

A single option in a `list` configuration field.
