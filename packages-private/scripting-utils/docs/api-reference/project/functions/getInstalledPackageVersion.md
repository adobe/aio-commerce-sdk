# `getInstalledPackageVersion()`

```ts
function getInstalledPackageVersion(packageName: string, cwd?: string): Promise<string | null>;
```

Defined in: [project.ts:146](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L146)

Resolve the installed package version from a project root.

## Parameters

| Parameter     | Type     | Description                        |
| ------------- | -------- | ---------------------------------- |
| `packageName` | `string` | Package name to resolve.           |
| `cwd?`        | `string` | Project directory to resolve from. |

## Returns

`Promise`\<`string` \| `null`\>
