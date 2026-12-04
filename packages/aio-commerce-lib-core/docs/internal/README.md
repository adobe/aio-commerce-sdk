# Internal Entrypoints

> [!WARNING] Everything under `@adobe/aio-commerce-lib-core/internal/*` is meant only for the packages of the Adobe Commerce SDK. It is not part of the public API: it can change or disappear in any release, including patch releases, and applications must not import it.

## Overview

The `internal/*` entrypoints hold the code that several SDK libraries share but that is not meant for SDK users. They replace the private `common-utils` and `scripting-utils` workspace packages, which used to be bundled into each library at build time.

| Entrypoint | Purpose | Runs in |
| --- | --- | --- |
| `internal/actions` | HTTP action router and middleware for runtime actions | Runtime actions |
| `internal/storage` | Key-value stores backed by `aio-lib-state` and `aio-lib-files` | Runtime actions |
| `internal/validation` | Valibot schema factories and `parseOrThrow` | Anywhere |
| `internal/logging` | Object inspection for log output | Node.js |
| `internal/aio` | AIO CLI project context, IMS token and `app.config.yaml` runtime actions | AIO CLI and scripts |
| `internal/env` | `.env` file editing and IMS credential sync | AIO CLI and scripts |
| `internal/filesystem` | Filesystem helpers such as `touch` | AIO CLI and scripts |
| `internal/process` | Detached background processes that outlive their starter | AIO CLI and scripts |
| `internal/project` | Package manager detection, `package.json` and dependency helpers | AIO CLI and scripts |
| `internal/yaml` | YAML document helpers and `ext.config.yaml` generation | AIO CLI and scripts |

## How It Works

The SDK libraries depend on `@adobe/aio-commerce-lib-core` as a regular dependency and import the internal entrypoints like any other subpath. Lib-core is never bundled into them: the shared code lives once in the lib-core package, and an application that installs several SDK libraries built against the same lib-core version gets a single copy.

Each entrypoint is a separate subpath with no side effects, and lib-core declares `"sideEffects": false`. Bundlers drop what an application doesn't use, so CLI-only code such as `internal/project` never reaches a runtime action bundle. The dependencies of the CLI-only entrypoints still get installed with lib-core.

The libraries are published with an exact version of lib-core (the `workspace:*` range is replaced at publish time), so each one always runs against the lib-core it was tested with. That is what makes it safe for the internal entrypoints to change without semver guarantees. When changing them:

- Update every consumer in the same pull request.
- Add a changeset for each consumer whose behavior changes. Consumers that only need the new lib-core version get a patch release from Changesets automatically.

## Adding Shared Code

Put code here when two or more SDK libraries need it and it is not meant for SDK users. Code that is useful to SDK users belongs in a public lib-core entrypoint instead. When adding a module:

- Create it as `source/internal/<name>/index.ts`; the build picks up every `index.ts` as an entrypoint.
- Add the matching `./internal/<name>` subpath to `exports` in `package.json`. `publishConfig.exports` covers it already.
- Mark the module documentation with `@internal`, and keep it free of top-level side effects.
- Add the runtime dependencies it needs to the `dependencies` of lib-core.
- Document it in this file, not in the public usage guide or API reference.

## Actions

```typescript
import { HttpActionRouter, logger } from "@adobe/aio-commerce-lib-core/internal/actions";
import { ok, created, notFound } from "@adobe/aio-commerce-lib-core/responses";

const router = new HttpActionRouter().use(logger());

router.get("/users/:id", {
  handler: (req, ctx) => {
    ctx.logger.info(`Fetching user ${req.params.id}`);
    return ok({ body: { id: req.params.id } });
  },
});

router.post("/users", {
  handler: (req) => created({ body: req.body }),
});

export const main = router.handler();
```

To add headers to every response, including 404 and 405, pass them at creation. Handler headers win on conflict.

```typescript
const router = new HttpActionRouter({
  headers: { "x-content-type-options": "nosniff" },
});
```

[Read the HTTP Action Router Guide →](./http-action-router.md)

## Validation

Valibot schema factories and helpers.

### Schema Factories

Pre-built schema factories for common validation patterns:

```typescript
import {
  stringValueSchema,
  booleanValueSchema,
  alphaNumericOrUnderscoreSchema,
  alphaNumericOrUnderscoreOrHyphenSchema,
} from "@adobe/aio-commerce-lib-core/internal/validation";

// Create a string schema with a descriptive error message
const nameSchema = stringValueSchema("name");

// Create a boolean schema with a descriptive error message
const enabledSchema = booleanValueSchema("enabled");

// Validate alphanumeric strings with underscores (e.g., "my_variable_1")
const identifierSchema = alphaNumericOrUnderscoreSchema("identifier");

// Validate alphanumeric strings with underscores and hyphens (e.g., "my-variable-1")
const slugSchema = alphaNumericOrUnderscoreOrHyphenSchema("slug");
```

### Parse or Throw

A utility function that parses input using a Valibot schema and throws a `CommerceSdkValidationError` if validation fails:

```typescript
import { parseOrThrow } from "@adobe/aio-commerce-lib-core/internal/validation";
import * as v from "valibot";

const userSchema = v.object({
  name: v.string(),
  age: v.number(),
});

// Throws CommerceSdkValidationError if input is invalid
const user = parseOrThrow(userSchema, { name: "John", age: 30 });
```

## Project

Helpers for working with the project structure and package managers:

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
} from "@adobe/aio-commerce-lib-core/internal/project";

import type { PackageInstallOptions } from "@adobe/aio-commerce-lib-core/internal/project";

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

// Detect the package manager (npm, pnpm, yarn, or bun)
const packageManager = await detectPackageManager();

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

Helpers for resolving and merging package dependencies (a `PackageDependency` is a `{ name, version }` pair):

```typescript
import {
  getInstalledPackageVersion,
  getPackageDependencyInstallPlan,
  mergePackageJsonDependencies,
  loadPackageJson,
} from "@adobe/aio-commerce-lib-core/internal/project";

import type { PackageDependency } from "@adobe/aio-commerce-lib-core/internal/project";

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

## Filesystem

`touch` creates an empty file when it doesn't exist, and leaves an existing file as it is:

```typescript
import { touch } from "@adobe/aio-commerce-lib-core/internal/filesystem";

await touch("output.log");
```

## YAML

Helpers for reading, manipulating, and generating YAML files:

```typescript
import {
  readYamlFile,
  getOrCreateSeq,
  getOrCreateMap,
  createOrUpdateExtConfig,
} from "@adobe/aio-commerce-lib-core/internal/yaml";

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

## Process

Helpers to run a Node.js script as a background process that outlives the process that started it:

```typescript
import {
  getTempLogPath,
  spawnDetached,
  waitForOwnerExit,
} from "@adobe/aio-commerce-lib-core/internal/process";

// In the starting process.
spawnDetached({
  script: "/path/to/worker.mjs",
  logPath: getTempLogPath("my-worker"),
});

// In the background process.
await waitForOwnerExit();
```

`spawnDetached` writes the output of the process to a log file and gives it a pipe on file descriptor 3. It also sets the environment variables `__AIO_COMMERCE_SDK_DETACHED_OWNER_PID`, with the pid of the starting process, and `__AIO_COMMERCE_SDK_DETACHED_LIVENESS_FD`, with the file descriptor of the pipe. `waitForOwnerExit` reads both and resolves when the pipe ends or when the owner pid is gone. Without the pipe, it relies on the pid check alone, and it rejects with a `RangeError` if the owner pid is missing or not valid.
