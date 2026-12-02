# `@adobe/aio-cli-plugin-commerce-app`

An oclif plugin for the `aio` CLI with the `aio commerce app` commands, which create, develop and operate App Management apps from their project folder. It installs on its own, next to the `@adobe/aio-cli-plugin-commerce` plugin, which has the other `aio commerce` commands.

## Installation

```sh
aio plugins install @adobe/aio-cli-plugin-commerce-app
```

## Usage

See the [Usage Guide](./docs/usage.md) for the commands and the App Builder hooks, and [How this plugin applies the conventions](./docs/conventions.md) for its exit codes, error codes and `--json` output.

## Contributing

This package is part of the Adobe Commerce SDK monorepo. Refer to the [Contributing Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/CONTRIBUTING.md) and [Development Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/DEVELOPMENT.md) for information on development setup and guidelines.

The build bundles the SDK libraries the commands import, so the built plugin runs from the repository:

```sh
pnpm --filter @adobe/aio-cli-plugin-commerce-app build
./cli/aio-cli-plugin-commerce-app/bin/run.js commerce app config encryption doctor
```

To try it inside `aio`, run `pnpm pack` in this folder, which writes the tarball to `.local-testing/` at the repository root, then `aio plugins install file:<tarball>`.
