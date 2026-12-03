# `ConfigDiff`

```ts
type ConfigDiff = {
  name: string;
  new?: ConfigChangeState;
  old?: ConfigChangeState;
  type: "added" | "modified" | "removed";
};
```

Defined in: [modules/audit/types.ts:28](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L28)

A scope-local configuration change, with sensitive values redacted.

## Properties

### name

```ts
name: string;
```

Defined in: [modules/audit/types.ts:30](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L30)

Configuration field name.

---

### new?

```ts
new?: ConfigChangeState;
```

Defined in: [modules/audit/types.ts:34](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L34)

New value and origin, absent for removed fields.

---

### old?

```ts
old?: ConfigChangeState;
```

Defined in: [modules/audit/types.ts:32](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L32)

Previous value and origin, absent for added fields.

---

### type

```ts
type: "added" | "modified" | "removed";
```

Defined in: [modules/audit/types.ts:36](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/audit/types.ts#L36)

Whether the local override was added, modified, or removed.
