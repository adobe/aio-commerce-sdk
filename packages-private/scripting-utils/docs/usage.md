# `@aio-commerce-sdk/scripting-utils` Documentation

## Overview

This package provides utility functions for Adobe Commerce SDK scripts and build tools. It includes helpers for:

- **[Project Utilities](#project-utilities)**: Package detection, file finding, and project structure helpers
- **[Filesystem Utilities](#filesystem-utilities)**: Optional file reads and empty file creation
- **[Environment Utilities](#environment-utilities)**: Reading and writing the variables of a `.env` file
- **[aio Utilities](#aio-utilities)**: The App Builder project, the aio CLI environment and the runtime actions of an app
- **[YAML Utilities](#yaml-utilities)**: YAML document manipulation and code generation
- **[Process Utilities](#process-utilities)**: Detached background processes that outlive their starter

## Project Utilities

Helpers for working with project structure and package managers:

```typescript
import {
  findUp,
  findNearestPackageJson,
  readPackageJson,
  loadPackageJson,
  isESM,
  getProjectRootDirectory,
  makeOutputDirFor,
  detectPackageManager,
  getExecCommand,
  getInstallCommand,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";

import type { PackageInstallOptions } from "@aio-commerce-sdk/scripting-utils/project";

// Find a file by walking up parent directories
const configPath = await findUp("tsconfig.json");

// Find the nearest package.json
const packageJsonPath = await findNearestPackageJson();

// Read and parse package.json
const packageJson = await readPackageJson();

// Load the nearest package.json with @npmcli/package-json
// (returns an editable instance, or null when not found)
const pkg = await loadPackageJson();

// Check if the project uses ESM
const esm = await isESM();

// Get the project root directory
const rootDir = await getProjectRootDirectory();

// Create an output directory relative to project root
const outputDir = await makeOutputDirFor("dist/generated");

// Detect the package manager (npm, pnpm, yarn, or bun). `stopDir` is the last
// folder to look for a lock file in, from the project root up.
const packageManager = await detectPackageManager(rootDir, { stopDir: rootDir });

// Get the exec command for a locally installed binary
// (npx, pnpm exec, yarn exec, or bun x)
const execCommand = getExecCommand(packageManager);

// Get the command to install dependencies, returned as a { command, args }
// pair (e.g. { command: "pnpm", args: ["add", "foo", "bar"] })
const installCommand = getInstallCommand(packageManager, ["foo", "bar"]);

// Pass PackageInstallOptions to install as development dependencies
// (adds the manager's dev flag, e.g. args: ["add", "--save-dev", "foo", "bar"])
const installOptions: PackageInstallOptions = { dev: true };
const devInstallCommand = getInstallCommand(
  packageManager,
  ["foo", "bar"],
  installOptions,
);

// Get the { command, args } pair that installs a project's declared dependencies
// (e.g. { command: "pnpm", args: ["i"] })
const projectInstallCommand = getProjectInstallCommand(packageManager);
```

Helpers for `&&` command chains, such as a hook or a package script:

```typescript
import {
  appendCommand,
  COMMAND_SEPARATOR,
  splitCommands,
} from "@aio-commerce-sdk/scripting-utils/project";

// ["npm run build", "npm test"]; an empty or missing chain has no commands
const commands = splitCommands("npm run build && npm test");

// "npm run build && npm test", without adding a command that is already there
const chain = appendCommand("npm run build", "npm test");

// The " && " that joins the commands of a chain
const joined = commands.join(COMMAND_SEPARATOR);
```

Helpers for resolving and merging package dependencies (a `PackageDependency` is a `{ name, version }` pair):

```typescript
import {
  getInstalledPackageVersion,
  getPackageDependencyInstallPlan,
  mergePackageJsonDependencies,
  loadPackageJson,
} from "@aio-commerce-sdk/scripting-utils/project";

import type { PackageDependency } from "@aio-commerce-sdk/scripting-utils/project";

// Resolve the installed version of a package (null when not installed)
const installedVersion = await getInstalledPackageVersion("react");

// Resolve which required dependencies are missing or installed
// with versions incompatible with the required semver range
const requiredDependencies: PackageDependency[] = [
  { name: "react", version: "^19.0.0" },
];

const { missing, incompatible } =
  await getPackageDependencyInstallPlan(requiredDependencies);

// Merge required dependencies into a package.json dependency map
// (only adds the ones not already declared)
const pkg = await loadPackageJson();
const dependencies = mergePackageJsonDependencies(
  pkg?.content.dependencies ?? {},
  requiredDependencies,
);
```

## Filesystem Utilities

Helpers for reading a file that may not exist and for creating an empty file:

```typescript
import {
  readOptionalFile,
  touch,
} from "@aio-commerce-sdk/scripting-utils/filesystem";

// The file's text, or undefined when there is no file
const contents = await readOptionalFile("/path/to/file.txt");

// Creates the file when it doesn't exist, and leaves an existing file as it is
await touch("output.log");
```

## Environment Utilities

Helpers for the `.env` file of a project:

```typescript
import {
  readEnvFile,
  writeEnvValues,
} from "@aio-commerce-sdk/scripting-utils/env";

// The variables of the file, or undefined when there is no file
const variables = await readEnvFile("/path/to/project/.env");

// Set each variable in place, or at the end of the file, creating the file when it is missing
await writeEnvValues("/path/to/project/.env", { NODE_ENV: "production" });
```

`writeEnvValues` quotes a value when it needs quotes to read back as written.

## aio Utilities

Helpers for the App Builder project that the aio CLI's config points at:

```typescript
import {
  getAioCliEnv,
  getAioProjectContext,
  loadAppActions,
} from "@aio-commerce-sdk/scripting-utils/aio";

// The current App Builder project and Runtime namespace
const { project, namespace } = getAioProjectContext();

// "stage" or "prod"
const env = getAioCliEnv();

// The runtime actions of the app in the working directory, by extension point and package,
// and whether each is a web action
const extensions = await loadAppActions();
```

`loadAppActions` loads the app as `aio app info` does, and throws the loader's error when `app.config.yaml` cannot be loaded or is invalid.

## YAML Utilities

Helpers for reading, manipulating, and generating YAML files:

```typescript
import {
  readYamlFile,
  getOrCreateSeq,
  getOrCreateMap,
  createOrUpdateExtConfig,
} from "@aio-commerce-sdk/scripting-utils/yaml";

// Read a YAML file into a Document
const doc = await readYamlFile("config.yaml");

// Get or create a sequence at a path
const items = getOrCreateSeq(doc, ["dependencies", "packages"]);
items.add("new-package");

// Get or create a map at a path
const settings = getOrCreateMap(doc, ["settings", "advanced"]);
settings.set("enabled", true);

// Create or update an ext.config.yaml file
await createOrUpdateExtConfig("ext.config.yaml", {
  hooks: {
    "post-app-build": "$packageExec my-build-script",
  },
  operations: {
    workerProcess: [{ type: "action", impl: "my-package/my-action" }],
  },
  runtimeManifest: {
    packages: {
      "my-package": {
        license: "Apache-2.0",
        actions: {
          "my-action": {
            function: "dist/actions/my-action.js",
            web: "yes",
            runtime: "nodejs:26",
          },
        },
      },
    },
  },
});
```

## Process Utilities

Helpers to run a Node.js script as a background process that outlives the process that started it:

```typescript
import {
  getTempLogPath,
  spawnDetached,
  waitForOwnerExit,
} from "@aio-commerce-sdk/scripting-utils/process";

// In the starting process.
spawnDetached({
  script: "/path/to/worker.mjs",
  logPath: getTempLogPath("my-worker"),
});

// In the background process.
await waitForOwnerExit();
```

`spawnDetached` writes the output of the process to a log file and gives it a pipe on file descriptor 3. It also sets the environment variables `__AIO_COMMERCE_SDK_DETACHED_OWNER_PID`, with the pid of the starting process, and `__AIO_COMMERCE_SDK_DETACHED_LIVENESS_FD`, with the file descriptor of the pipe. `waitForOwnerExit` reads both and resolves when the pipe ends or when the owner pid is gone. Without the pipe, it relies on the pid check alone, and it rejects with a `RangeError` if the owner pid is missing or not valid.

## API Reference

For a complete list of all available types, functions, and utilities, see the [API Reference](./api-reference/README.md).
