# `@aio-commerce-sdk/test-utils` Documentation

## Filesystem utilities

`withTempFiles` writes the given files to a temporary directory, runs the callback with its path, and deletes the directory afterwards, even when the callback throws. `withChdir` runs a callback in the given directory and then restores the working directory.

```typescript
import { withChdir, withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";

const result = await withTempFiles(
  {
    "config.json": JSON.stringify({ key: "value" }),
    "data/input.txt": "Hello, World!",
  },
  (tempDir) => withChdir(tempDir, () => processFiles()),
);
```

## Instance plugin hooks

The aio commerce plugins in `cli/` select an instance through the instance plugin's `commerce:instance:resolve` and `commerce:instance:bind` hooks, and the instance plugin lives in another repository. `instancePluginHooks` gives core's command runner fakes of both hooks. They keep the selected instance in aio's config under `commerce.instance`, take an instance only as a base URL, and fail with the instance plugin's error codes, such as `invalid-instance` and `org-mismatch`.

```typescript
import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { instancePluginHooks } from "@aio-commerce-sdk/test-utils/instance-plugin";

const root = new URL("../..", import.meta.url);
const runCommand = createCommandRunner({ hooks: instancePluginHooks(root), root });
```
