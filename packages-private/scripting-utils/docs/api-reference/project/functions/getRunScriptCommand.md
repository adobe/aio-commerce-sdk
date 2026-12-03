# `getRunScriptCommand()`

```ts
function getRunScriptCommand(packageManager: "npm" | "pnpm" | "yarn" | "bun", scriptName: string): string;
```

Defined in: [project.ts:369](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L369)

Get the command that runs a package script.

## Parameters

| Parameter        | Type                                       | Description                   |
| ---------------- | ------------------------------------------ | ----------------------------- |
| `packageManager` | `"npm"` \| `"pnpm"` \| `"yarn"` \| `"bun"` | The detected package manager. |
| `scriptName`     | `string`                                   | Package script name.          |

## Returns

`string`
