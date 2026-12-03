# `CustomScopeInput`

```ts
type CustomScopeInput = {
  children?: CustomScopeInput[];
  code: string;
  id?: string;
  is_editable: boolean;
  is_final: boolean;
  label: string;
  level?: string;
};
```

Defined in: [types/api.ts:100](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L100)

Input type for a custom scope definition.

## Properties

### children?

```ts
children?: CustomScopeInput[];
```

Defined in: [types/api.ts:114](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L114)

Optional child scopes for hierarchical structures.

---

### code

```ts
code: string;
```

Defined in: [types/api.ts:104](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L104)

Unique code identifier for the scope.

---

### id?

```ts
id?: string;
```

Defined in: [types/api.ts:102](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L102)

Optional scope ID. If not provided, a new scope will be created.

---

### is\_editable

```ts
is_editable: boolean;
```

Defined in: [types/api.ts:110](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L110)

Whether the scope configuration can be edited.

---

### is\_final

```ts
is_final: boolean;
```

Defined in: [types/api.ts:112](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L112)

Whether this is a final (leaf) scope that cannot have children.

---

### label

```ts
label: string;
```

Defined in: [types/api.ts:106](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L106)

Human-readable label for the scope.

---

### level?

```ts
level?: string;
```

Defined in: [types/api.ts:108](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L108)

Optional level. Defaults to base level if not provided.
