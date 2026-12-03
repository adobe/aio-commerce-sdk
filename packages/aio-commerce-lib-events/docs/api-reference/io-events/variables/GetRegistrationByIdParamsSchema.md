# `GetRegistrationByIdParamsSchema`

```ts
const GetRegistrationByIdParamsSchema: ObjectSchema<{
  consumerOrgId: StringSchema<`Expected a string value for '${string}'`>;
  projectId: StringSchema<`Expected a string value for '${string}'`>;
  registrationId: StringSchema<`Expected a string value for '${string}'`>;
  workspaceId: StringSchema<`Expected a string value for '${string}'`>;
}, undefined>;
```

Defined in: [io-events/api/event-registrations/schema.ts:162](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-events/source/io-events/api/event-registrations/schema.ts#L162)

Schema for getting a registration by ID.
