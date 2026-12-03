# `UnregisterExtensionParamsSchema`

```ts
const UnregisterExtensionParamsSchema: ObjectSchema<{
  extensionName: SchemaWithPipe<readonly [StringSchema<undefined>, MinLengthAction<string, 1, undefined>]>;
  workspaceName: SchemaWithPipe<readonly [StringSchema<undefined>, MinLengthAction<string, 1, undefined>]>;
}, undefined>;
```

Defined in: [aio-commerce-lib-admin-ui/source/api/extensions/schema.ts:23](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-admin-ui/source/api/extensions/schema.ts#L23)

Parameters for DELETE /V1/adminuisdk/extension/{workspaceName}/{extensionName}.
