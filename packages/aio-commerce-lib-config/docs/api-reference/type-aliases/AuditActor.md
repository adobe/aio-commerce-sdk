# `AuditActor`

```ts
type AuditActor = {
  source?: string;
  userId?: string;
};
```

Defined in: [modules/audit/types.ts:20](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L20)

Application-supplied attribution, not an authenticated identity assertion.

## Properties

### source?

```ts
source?: string;
```

Defined in: [modules/audit/types.ts:24](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L24)

Application or system responsible for the change.

---

### userId?

```ts
userId?: string;
```

Defined in: [modules/audit/types.ts:22](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L22)

Stable user identifier supplied by the application's authenticated context.
