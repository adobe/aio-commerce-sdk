# `GetAuditLogResponse`

```ts
type GetAuditLogResponse = {
  entries: AuditEntry[];
  pagination: {
     hasMore: boolean;
     limit: number;
     offset: number;
     total: number;
  };
};
```

Defined in: [modules/audit/types.ts:68](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L68)

Audit records ordered newest first, with pagination metadata.

## Properties

### entries

```ts
entries: AuditEntry[];
```

Defined in: [modules/audit/types.ts:70](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L70)

Matching records in the requested page.

---

### pagination

```ts
pagination: {
  hasMore: boolean;
  limit: number;
  offset: number;
  total: number;
};
```

Defined in: [modules/audit/types.ts:72](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L72)

Pagination over matching records, not storage-level pagination.

#### hasMore

```ts
hasMore: boolean;
```

#### limit

```ts
limit: number;
```

#### offset

```ts
offset: number;
```

#### total

```ts
total: number;
```
