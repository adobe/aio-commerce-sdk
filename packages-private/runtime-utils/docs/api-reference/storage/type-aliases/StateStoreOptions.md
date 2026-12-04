# `StateStoreOptions`

```ts
type StateStoreOptions = {
  keyPrefix?: string;
  ttlSeconds?: number;
};
```

Defined in: [storage/types.ts:65](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/storage/types.ts#L65)

Options for creating a lib-state based store.

## Properties

### keyPrefix?

```ts
keyPrefix?: string;
```

Defined in: [storage/types.ts:67](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/storage/types.ts#L67)

Key prefix for all entries.

---

### ttlSeconds?

```ts
ttlSeconds?: number;
```

Defined in: [storage/types.ts:69](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/storage/types.ts#L69)

TTL in seconds for cached entries.
