# `@aio-commerce-sdk/config-tsdown`

Shared TSDown build configuration for the Adobe Commerce SDK monorepo.

This internal package provides a consistent build configuration for all packages in the monorepo, ensuring uniform output structure and build behavior across the project.

## Overview

[TSDown](https://tsdown.dev/) is a specialized TypeScript bundler designed for library development. This configuration package provides:

- Dual-format bundling (CommonJS and ESM)
- Automatic type declaration generation
- Tree-shaking optimization
- Consistent output directory structure
- Build hooks for post-processing

## Installation

This is a private package used internally within the monorepo. It's automatically included when you create a new package using the `create-package` generator.

```json
{
  "devDependencies": {
    "@aio-commerce-sdk/config-tsdown": "workspace:*"
  }
}
```

## Usage

In your package's `tsdown.config.ts`:

```typescript
import { baseConfig } from "@aio-commerce-sdk/config-tsdown";
import { defineConfig } from "tsdown";

export default defineConfig({
  ...baseConfig,
  entry: ["source/index.ts"],
});
```

### Multiple Entry Points

For packages with multiple entry points:

```typescript
import { baseConfig } from "@aio-commerce-sdk/config-tsdown";
import { defineConfig } from "tsdown";

export default defineConfig({
  ...baseConfig,
  entry: ["source/index.ts", "source/auth.ts", "source/utils.ts"],
});
```

## Configuration Details

The base configuration provides:

### Output Structure

```
dist/
├── cjs/           # CommonJS bundles
│   ├── index.cjs
│   └── index.d.cts
└── es/            # ESM bundles
    ├── index.js
    └── index.d.ts
```

### Build Features

- **Formats**: Both `cjs` and `esm` outputs
- **Type Declarations**: Automatic `.d.ts` and `.d.cts` generation
- **Tree-shaking**: Enabled by default for optimal bundle sizes
- **Legal Comments**: Preserved inline in the output
- **Source Maps**: Not included by default

## Selective Bundling

The base configuration bundles the source of the workspace's private packages into the package being built, and keeps their third-party dependencies external. After tree-shaking, it writes `.build/package.json`, a copy of the package's `package.json` that also declares those surviving dependencies; `sdk-prepack` swaps it in when the package is packed. Every build removes `.build` first, so a package never gets packed with a file left by an older build.

- Every package in `packages-private/` and `packages-internal/` is bundled this way, whether it is `private` or not.
- A package that lives elsewhere can be bundled the same way by listing its name, resolved from the package being built:

  ```typescript
  import { baseConfig } from "@aio-commerce-sdk/config-tsdown/tsdown.config.base";
  import { selectiveBundlePlugin } from "@aio-commerce-sdk/config-tsdown/selective-bundle";
  import { mergeConfig } from "tsdown";

  export default {
    ...mergeConfig(baseConfig, { entry: ["source/index.ts"] }),
    plugins: [selectiveBundlePlugin({ privatePackages: ["@scope/shared"] })],
  };
  ```

- When several bundled packages declare the same dependency, the narrowest range is declared, and every other range must contain it. When the package being built declares the dependency itself, as a dependency or a peer, its own range is kept and must fit inside that one. A wider range, such as `*` against `^1.0.0`, fails the build by design: the package being built publishes its own range, so a wider one would let a consumer install a version the bundled code doesn't support. Prerelease versions count as inside a range that contains them, so `1.2.0-beta.1` fits inside `^1.0.0`. `catalog:` and `workspace:` specifiers are resolved before comparing. The build fails when the ranges can't be reconciled.
- A dependency that any bundled package declares as a peer is declared as a peer of the package being built, so the consumer installs the one copy every package shares. Otherwise it is declared as a dependency.

## Customization

While the base configuration should work for most packages, you can override any setting:

```typescript
import { baseConfig } from "@aio-commerce-sdk/config-tsdown";
import { defineConfig } from "tsdown";

export default defineConfig({
  ...baseConfig,
  entry: ["source/index.ts"],

  // Override specific options
  outputOptions: {
    ...baseConfig.outputOptions,
    sourcemap: true, // Enable source maps
  },

  // Add additional formats
  format: ["cjs", "esm", "iife"],
});
```

## Best Practices

1. **Always extend the base config** to maintain consistency across the monorepo
2. **List all entry points** explicitly in the `entry` array
3. **Keep the default output structure** unless you have specific requirements
4. **Test your build output** to ensure it matches expectations

## Troubleshooting

### Type declarations in wrong location

The base configuration includes a post-build hook that automatically moves CJS type declarations and sub-directories to the correct directory (they are misplaced by default). If you're experiencing issues, ensure you're not overriding the `hooks` configuration.

### Missing exports

Ensure all your entry points are listed in the `entry` array and that your `package.json` exports field correctly references the built files.

## Related

- [TSDown Documentation](https://tsdown.dev/) - Official TSDown documentation
- [Development Guide](../../.github/DEVELOPMENT.md#configuring-the-build) - Build configuration guidelines
