# `detectPackageManager()`

```ts
function detectPackageManager(projectRoot: string): Promise<"npm" | "pnpm" | "yarn" | "bun">;
```

Defined in: [project.ts:332](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L332)

Detect the package manager for a project.

## Parameters

| Parameter     | Type     | Description                                                |
| ------------- | -------- | ---------------------------------------------------------- |
| `projectRoot` | `string` | Resolved project root containing package-manager metadata. |

## Returns

`Promise`\<`"npm"` \| `"pnpm"` \| `"yarn"` \| `"bun"`\>
