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
