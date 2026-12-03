# `makeOutputDirFor()`

```ts
function makeOutputDirFor(fileOrFolder: string, projectRoot: string): Promise<string>;
```

Defined in: [project.ts:272](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L272)

Creates an output directory relative to the project root.

## Parameters

| Parameter      | Type     | Description                           |
| -------------- | -------- | ------------------------------------- |
| `fileOrFolder` | `string` | Project-relative directory to create. |
| `projectRoot`  | `string` | Resolved project root.                |

## Returns

`Promise`\<`string`\>
