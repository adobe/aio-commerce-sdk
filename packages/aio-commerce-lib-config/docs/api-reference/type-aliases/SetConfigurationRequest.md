# `SetConfigurationRequest`

```ts
type SetConfigurationRequest = {
  config: SetConfigValue[];
  metadata?: {
     actor?: AuditActor;
  };
};
```

Defined in: [types/api.ts:61](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L61)

Request type for setting configuration values.

## Properties

### config

```ts
config: SetConfigValue[];
```

Defined in: [types/api.ts:63](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L63)

Array of configuration name-value pairs to set.

---

### metadata?

```ts
metadata?: {
  actor?: AuditActor;
};
```

Defined in: [types/api.ts:65](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L65)

Application-supplied actor metadata; not proof of the caller's identity.

#### actor?

```ts
actor?: AuditActor;
```
