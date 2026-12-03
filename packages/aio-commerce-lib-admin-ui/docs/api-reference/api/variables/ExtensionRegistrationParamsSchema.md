# `ExtensionRegistrationParamsSchema`

```ts
const ExtensionRegistrationParamsSchema: ObjectSchema<{
  extensionName: SchemaWithPipe<readonly [StringSchema<undefined>, MinLengthAction<string, 1, undefined>]>;
  extensionTitle: SchemaWithPipe<readonly [StringSchema<undefined>, MinLengthAction<string, 1, undefined>]>;
  extensionWorkspace: SchemaWithPipe<readonly [StringSchema<undefined>, MinLengthAction<string, 1, undefined>]>;
}, undefined>;
```

Defined in: [aio-commerce-lib-admin-ui/source/api/extensions/schema.ts:16](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-admin-ui/source/api/extensions/schema.ts#L16)

Parameters for POST /V1/adminuisdk/extension.
