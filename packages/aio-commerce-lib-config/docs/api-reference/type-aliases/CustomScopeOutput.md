# `CustomScopeOutput`

```ts
type CustomScopeOutput = {
  children?: CustomScopeOutput[];
  code: string;
  id: string;
  is_editable: boolean;
  is_final: boolean;
  label: string;
  level: string;
};
```

Defined in: [types/api.ts:132](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L132)

Output type for a custom scope definition (includes assigned ID).

## Properties

### children?

```ts
children?: CustomScopeOutput[];
```

Defined in: [types/api.ts:146](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L146)

Optional child scopes for hierarchical structures.

---

### code

```ts
code: string;
```

Defined in: [types/api.ts:136](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L136)

Unique code identifier for the scope.

---

### id

```ts
id: string;
```

Defined in: [types/api.ts:134](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L134)

Assigned scope ID.

---

### is\_editable

```ts
is_editable: boolean;
```

Defined in: [types/api.ts:142](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L142)

Whether the scope configuration can be edited.

---

### is\_final

```ts
is_final: boolean;
```

Defined in: [types/api.ts:144](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L144)

Whether this is a final (leaf) scope that cannot have children.

---

### label

```ts
label: string;
```

Defined in: [types/api.ts:138](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L138)

Human-readable label for the scope.

---

### level

```ts
level: string;
```

Defined in: [types/api.ts:140](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L140)

Scope level.
