# `InitializeAsyncOptions`

```ts
type InitializeAsyncOptions = InitializeBaseOptions & (
  | {
  params: RuntimeActionParams;
  schema: any[];
}
  | {
  params?: undefined;
  schema?: undefined;
});
```

Defined in: [config-manager.ts:69](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/config-manager.ts#L69)

Options for initializing the configuration library with a schema that may require runtime resolution.
