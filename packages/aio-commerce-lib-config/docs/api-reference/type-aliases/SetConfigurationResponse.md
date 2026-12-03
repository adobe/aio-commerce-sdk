# `SetConfigurationResponse`

```ts
type SetConfigurationResponse = {
  config: {
     name: string;
     value: BusinessConfigSchemaValue;
  }[];
  message: string;
  scope: {
     code: string;
     id: string;
     level: string;
  };
  timestamp: string;
};
```

Defined in: [types/api.ts:71](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L71)

Response type for setting configuration values.

## Properties

### config

```ts
config: {
  name: string;
  value: BusinessConfigSchemaValue;
}[];
```

Defined in: [types/api.ts:83](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L83)

Array of updated configuration values.

#### name

```ts
name: string;
```

#### value

```ts
value: BusinessConfigSchemaValue;
```

---

### message

```ts
message: string;
```

Defined in: [types/api.ts:73](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L73)

Success message.

---

### scope

```ts
scope: {
  code: string;
  id: string;
  level: string;
};
```

Defined in: [types/api.ts:77](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L77)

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

---

### timestamp

```ts
timestamp: string;
```

Defined in: [types/api.ts:75](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/types/api.ts#L75)

ISO timestamp of when the configuration was updated.
