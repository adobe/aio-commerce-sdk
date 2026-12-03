# `AuditEntry`

```ts
type AuditEntry = {
  actor: AuditActor;
  changes: ConfigDiff[];
  id: string;
  scope: {
     code: string;
     id: string;
     level: string;
  };
  timestamp: string;
};
```

Defined in: [modules/audit/types.ts:40](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L40)

Read-only record of a business configuration change.

## Properties

### actor

```ts
actor: AuditActor;
```

Defined in: [modules/audit/types.ts:48](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L48)

Supplied attribution; empty when the application did not provide it.

---

### changes

```ts
changes: ConfigDiff[];
```

Defined in: [modules/audit/types.ts:50](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L50)

Changed fields only; no configuration snapshot or historical credentials.

---

### id

```ts
id: string;
```

Defined in: [modules/audit/types.ts:42](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L42)

Unique record identifier.

---

### scope

```ts
scope: {
  code: string;
  id: string;
  level: string;
};
```

Defined in: [modules/audit/types.ts:46](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L46)

Scope whose local overrides changed.

#### code

```ts
code: string;
```

#### id

```ts
id: string;
```

#### level

```ts
level: string;
```

---

### timestamp

```ts
timestamp: string;
```

Defined in: [modules/audit/types.ts:44](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L44)

ISO timestamp of the change.
