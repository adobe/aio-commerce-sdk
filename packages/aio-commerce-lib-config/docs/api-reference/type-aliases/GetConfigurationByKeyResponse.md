# `GetConfigurationByKeyResponse`

```ts
type GetConfigurationByKeyResponse = {
  config: ConfigValue | null;
  scope: {
     code: string;
     id: string;
     level: string;
  };
};
```

Defined in: [types/api.ts:47](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L47)

Response type for getting a single configuration value by key.

## Properties

### config

```ts
config: ConfigValue | null;
```

Defined in: [types/api.ts:55](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L55)

The configuration value, or null if not found.

---

### scope

```ts
scope: {
  code: string;
  id: string;
  level: string;
};
```

Defined in: [types/api.ts:49](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L49)

Scope information including id, code, and level.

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
