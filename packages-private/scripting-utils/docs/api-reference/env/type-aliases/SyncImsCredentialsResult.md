# `SyncImsCredentialsResult`

```ts
type SyncImsCredentialsResult = 
  | {
  ok: true;
}
  | {
  ok: false;
  reason: "missing-env" | "no-ims-context";
};
```

Defined in: [env.ts:116](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/env.ts#L116)
