# `GridTypeSchema`

```ts
const GridTypeSchema: PicklistSchema<readonly ["order", "product", "customer", "invoice", "creditmemo", "shipment", "newsletter"], undefined>;
```

Defined in: [aio-commerce-lib-admin-ui/source/grid-columns/requests/schema.ts:26](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-admin-ui/source/grid-columns/requests/schema.ts#L26)

Grid identifier sent by Commerce on the `commerce/backend-ui/2` wire contract.

Credit memo grids send `"creditmemo"` — not `"creditMemo"` — even though the corresponding
config key (`adminUi.creditMemo`) is camelCase; see the Commerce module's `CustomColumn::GRID_MAP`.

## See

[Magento module reference](https://github.com/magento-commerce/adobe-commerce-backend-uix)
