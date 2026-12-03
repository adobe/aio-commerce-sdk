# `WebhookDefinition`

```ts
type WebhookDefinition = 
  | v.InferInput<typeof WebhookDefinitionBaseSchema>
| v.InferInput<typeof WebhookDefinitionWithUrlSchema>;
```

Defined in: [aio-commerce-lib-app/source/config/schema/webhooks.ts:168](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/config/schema/webhooks.ts#L168)

Nested webhook payload (webhook_method, fields, etc.) — union of base shape and url-carrying shape.
