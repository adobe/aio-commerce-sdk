# `useCustomerContext()`

```ts
function useCustomerContext(): Result<CustomerContext>;
```

Defined in: [aio-commerce-lib-admin-ui/source/web/react/commerce/hooks/use-extension-context.ts:103](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-admin-ui/source/web/react/commerce/hooks/use-extension-context.ts#L103)

Returns the customer identifier from the Commerce shared context as a string.
Numeric identifiers are converted to strings; existing strings retain leading zeros.

Returns an error outside the Commerce shared context or when the customer identifier is
missing, null, or not a string or finite number. The store identifier is not required.

## Returns

`Result`\<[`CustomerContext`](../type-aliases/CustomerContext.md)\>
