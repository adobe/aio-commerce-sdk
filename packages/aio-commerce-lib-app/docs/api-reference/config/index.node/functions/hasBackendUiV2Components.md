# `hasBackendUiV2Components()`

```ts
function hasBackendUiV2Components<T extends AnyCommerceAppConfig>(config: T): config is AdminUiConfig<T>;
```

Defined in: [aio-commerce-lib-app/source/config/schema/admin-ui.ts:648](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/config/schema/admin-ui.ts#L648)

Check whether the config declares an Admin UI component that requires the
`commerce/backend-ui/2` extension point — a menu, grid columns, mass actions,
view buttons, or native UI replaced pages. Custom ACL resources are
deliberately excluded: they reach Commerce through the `extensibility/1`
app-config payload, not backend-ui/2. Custom-attribute grid columns also need
no backend-ui/2 registration because Commerce reads their values locally.

## Type Parameters

| Type Parameter                                                     |
| ------------------------------------------------------------------ |
| <a id="type-parameter-t"></a> `T` _extends_ `AnyCommerceAppConfig` |

## Parameters

| Parameter | Type |
| --------- | ---- |
| `config`  | `T`  |

## Returns

`config is AdminUiConfig<T>`
