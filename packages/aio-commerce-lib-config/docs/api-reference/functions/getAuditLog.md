# `getAuditLog()`

```ts
function getAuditLog(selector?: SelectorBy, filters?: GetAuditLogRequest): Promise<GetAuditLogResponse>;
```

Defined in: [audit-manager.ts:53](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/audit-manager.ts#L53)

Reads business configuration changes, newest first, without changing live configuration.
Sensitive values are redacted; actor identity must be supplied by the writing application.

## Parameters

| Parameter   | Type                                                          | Description                                        |
| ----------- | ------------------------------------------------------------- | -------------------------------------------------- |
| `selector?` | [`SelectorBy`](../type-aliases/SelectorBy.md)                 | Optional scope selector; omit to query all scopes. |
| `filters?`  | [`GetAuditLogRequest`](../type-aliases/GetAuditLogRequest.md) | Optional actor, date, and pagination filters.      |

## Returns

`Promise`\<[`GetAuditLogResponse`](../type-aliases/GetAuditLogResponse.md)\>

## Example

```typescript
const { entries } = await getAuditLog(byScopeId("id-global"), { userId: "operator-123" });
```
