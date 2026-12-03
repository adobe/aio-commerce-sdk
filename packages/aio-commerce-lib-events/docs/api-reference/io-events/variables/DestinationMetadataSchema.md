# `DestinationMetadataSchema`

```ts
const DestinationMetadataSchema: ObjectSchema<{
  awsAccountId: OptionalSchema<SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, RegexAction<string, "Expected AWS account ID to be a 12-digit number">]>, undefined>;
  awsRegion: OptionalSchema<SchemaWithPipe<readonly [StringSchema<`Expected a string value for '${string}'`>, RegexAction<string, "Expected AWS region in format like 'us-east-1'">]>, undefined>;
}, undefined>;
```

Defined in: [io-events/api/event-registrations/schema.ts:46](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-events/source/io-events/api/event-registrations/schema.ts#L46)

Schema for AWS EventBridge destination metadata.
