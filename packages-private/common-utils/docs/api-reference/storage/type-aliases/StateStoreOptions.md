# `StateStoreOptions`

```ts
type StateStoreOptions = {
  keyPrefix?: string;
  ttlSeconds?: number;
};
```

Defined in: [storage/types.ts:65](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/common-utils/source/storage/types.ts#L65)

Options for creating a lib-state based store.

## Properties

### keyPrefix?

```ts
keyPrefix?: string;
```

Defined in: [storage/types.ts:67](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/common-utils/source/storage/types.ts#L67)

Key prefix for all entries.

---

### ttlSeconds?

```ts
ttlSeconds?: number;
```

Defined in: [storage/types.ts:69](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/common-utils/source/storage/types.ts#L69)

TTL in seconds for cached entries.
