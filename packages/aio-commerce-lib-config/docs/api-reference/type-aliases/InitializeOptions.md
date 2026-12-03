# `InitializeOptions`

```ts
type InitializeOptions = InitializeBaseOptions & {
  schema?: any[];
};
```

Defined in: [config-manager.ts:63](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/config-manager.ts#L63)

Options for initializing the configuration library with a static schema.

## Type Declaration

### schema?

```ts
schema?: any[];
```

Optional schema to use as the source of truth. If omitted, uses the previously-set one.
