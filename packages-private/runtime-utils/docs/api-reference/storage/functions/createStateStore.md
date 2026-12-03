# `createStateStore()`

```ts
function createStateStore<T>(options?: StateStoreOptions): Promise<KeyValueStore<T>>;
```

Defined in: [storage/state-store.ts:48](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/common-utils/source/storage/state-store.ts#L48)

Creates a generic key-value store backed by @adobe/aio-lib-state.
Provides fast, TTL-based caching for temporary data.

## Type Parameters

| Type Parameter                    | Description                |
| --------------------------------- | -------------------------- |
| <a id="type-parameter-t"></a> `T` | The type of data to store. |

## Parameters

| Parameter  | Type                                                        | Description                          |
| ---------- | ----------------------------------------------------------- | ------------------------------------ |
| `options?` | [`StateStoreOptions`](../type-aliases/StateStoreOptions.md) | Configuration options for the store. |

## Returns

`Promise`\<[`KeyValueStore`](../type-aliases/KeyValueStore.md)\<`T`\>\>

A KeyValueStore implementation.

## Example

```typescript
interface UserSession {
  userId: string;
  token: string;
}

const store = await createStateStore<UserSession>({
  keyPrefix: "session",
  ttlSeconds: 3600, // 1 hour
});

await store.put("user-123", { userId: "123", token: "abc" });
const session = await store.get("user-123");
```
