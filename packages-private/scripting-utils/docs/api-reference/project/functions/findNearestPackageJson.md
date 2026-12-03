# `findNearestPackageJson()`

```ts
function findNearestPackageJson(cwd?: string): Promise<string | null>;
```

Defined in: [project.ts:89](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages-private/scripting-utils/source/project.ts#L89)

Find the nearest package.json file in the current working directory or its parents

## Parameters

| Parameter | Type     | Description                   |
| --------- | -------- | ----------------------------- |
| `cwd?`    | `string` | The current working directory |

## Returns

`Promise`\<`string` \| `null`\>
