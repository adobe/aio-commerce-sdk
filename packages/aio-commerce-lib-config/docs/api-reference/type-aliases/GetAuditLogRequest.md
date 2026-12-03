# `GetAuditLogRequest`

```ts
type GetAuditLogRequest = {
  endDate?: string;
  limit?: number;
  offset?: number;
  startDate?: string;
  userId?: string;
};
```

Defined in: [modules/audit/types.ts:54](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L54)

Filters for querying business configuration audit records.

## Properties

### endDate?

```ts
endDate?: string;
```

Defined in: [modules/audit/types.ts:60](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L60)

Inclusive upper timestamp bound.

---

### limit?

```ts
limit?: number;
```

Defined in: [modules/audit/types.ts:62](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L62)

Maximum records to return, from 1 to 1000; defaults to 50.

---

### offset?

```ts
offset?: number;
```

Defined in: [modules/audit/types.ts:64](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L64)

Zero-based record offset; defaults to 0.

---

### startDate?

```ts
startDate?: string;
```

Defined in: [modules/audit/types.ts:58](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L58)

Inclusive lower timestamp bound.

---

### userId?

```ts
userId?: string;
```

Defined in: [modules/audit/types.ts:56](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L56)

Exact actor identifier.
