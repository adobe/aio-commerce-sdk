# `CreditMemoViewButtonRequestSchema`

```ts
const CreditMemoViewButtonRequestSchema: ObjectSchema<{
  creditMemoId: SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, NonEmptyAction<string, `The value of "${string}" must not be empty`>]>;
  id: SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, NonEmptyAction<string, `The value of "${string}" must not be empty`>]>;
  requestId: SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, NonEmptyAction<string, `The value of "${string}" must not be empty`>]>;
}, undefined>;
```

Defined in: [aio-commerce-lib-admin-ui/source/credit-memo-view-buttons/schema.ts:21](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-admin-ui/source/credit-memo-view-buttons/schema.ts#L21)

Schema for a credit memo view-button worker request.
`id` identifies the clicked button; `creditMemoId` identifies the credit memo being viewed.
All three fields must be non-empty strings.
