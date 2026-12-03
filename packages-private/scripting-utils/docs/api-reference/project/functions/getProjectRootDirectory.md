# `getProjectRootDirectory()`

```ts
function getProjectRootDirectory(cwd?: string): Promise<string>;
```

Defined in: [project.ts:256](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L256)

Finds the project root from the nearest ancestor package.json.

## Parameters

| Parameter | Type     | Description                            |
| --------- | -------- | -------------------------------------- |
| `cwd?`    | `string` | Directory from which to search upward. |

## Returns

`Promise`\<`string`\>
