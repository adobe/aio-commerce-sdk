# `@aio-commerce-sdk/test-utils` Documentation

## Filesystem Utilities

`withTempFiles` creates a temporary directory with the given files, runs the callback with its path and removes the directory afterwards, even when the callback throws. `withChdir` runs a callback with the working directory changed to the given path and restores it afterwards.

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
