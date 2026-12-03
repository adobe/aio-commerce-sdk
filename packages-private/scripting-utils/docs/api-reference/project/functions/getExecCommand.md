# `getExecCommand()`

```ts
function getExecCommand(packageManager: "npm" | "pnpm" | "yarn" | "bun"): string;
```

Defined in: [project.ts:355](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L355)

Get the exec command that runs a **locally installed** binary from
`node_modules/.bin` for the given package manager.

## Parameters

| Parameter        | Type                                       | Description                  |
| ---------------- | ------------------------------------------ | ---------------------------- |
| `packageManager` | `"npm"` \| `"pnpm"` \| `"yarn"` \| `"bun"` | The detected package manager |

## Returns

`string`
