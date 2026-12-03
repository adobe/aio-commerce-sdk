# `invoiceViewButtonErrorResponse()`

```ts
function invoiceViewButtonErrorResponse(statusCode: number, errorMessage: string): ErrorResponse<InvoiceViewButtonErrorBody>;
```

Defined in: [aio-commerce-lib-admin-ui/source/invoice-view-buttons/presets.ts:61](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-admin-ui/source/invoice-view-buttons/presets.ts#L61)

Builds an error response for an invoice view-button worker.

## Parameters

| Parameter      | Type     | Description                                |
| -------------- | -------- | ------------------------------------------ |
| `statusCode`   | `number` | The HTTP status code to return.            |
| `errorMessage` | `string` | The message included in the response body. |

## Returns

`ErrorResponse`\<[`InvoiceViewButtonErrorBody`](../type-aliases/InvoiceViewButtonErrorBody.md)\>

## Example

```ts
return invoiceViewButtonErrorResponse(500, "Could not export the invoice");
```
