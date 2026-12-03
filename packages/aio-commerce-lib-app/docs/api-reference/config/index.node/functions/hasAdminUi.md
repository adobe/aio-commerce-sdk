# `hasAdminUi()`

```ts
function hasAdminUi<T extends AnyCommerceAppConfig>(config: T): config is AdminUiConfig<T>;
```

Defined in: [aio-commerce-lib-app/source/config/schema/admin-ui.ts:682](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/config/schema/admin-ui.ts#L682)

Check whether the config declares at least one Admin UI component (menu, grid
columns, custom-attribute columns, mass actions, view buttons, native UI
replaced pages, or custom ACL resources). A component-less `adminUi` block
is treated as absent — it registers nothing.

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
