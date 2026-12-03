# `BusinessConfigSchemaField`

```ts
type BusinessConfigSchemaField = Exclude<any[][number], {
  type: "dynamicList";
}>;
```

Defined in: [modules/schema/types.ts:22](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/schema/types.ts#L22)

A single static configuration field (one of: list, text, password, email, url, phone, boolean).
