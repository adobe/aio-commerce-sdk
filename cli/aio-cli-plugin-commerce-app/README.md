# `@adobe/aio-cli-plugin-commerce-app`

An oclif plugin for the `aio` CLI with the `aio commerce app` commands, which create, develop and operate App Management apps from their project folder. It ships with the `@adobe/aio-cli-plugin-commerce` plugin, which has the other `aio commerce` commands.

## Installation

```bash
aio plugins install @adobe/aio-cli-plugin-commerce
```

## Usage

See the [Usage Guide](./docs/usage.md) for what the commands and the App Builder hooks do, and [How this plugin applies the conventions](./docs/conventions.md) for how they report results, prompt and pick the instance.

## Development

From this folder, run the commands from their TypeScript source, with the SDK packages of the workspace, through the development entry. It needs no build:

```bash
./bin/dev.js commerce app --help
```

Run it from an app project's folder to try a command on that project. The built plugin loads `@adobe/aio-commerce-lib-core` as a dependency, so it runs only where that package is installed from npm. To try unreleased SDK changes with `aio plugins install`, publish an alpha snapshot and install the plugin from it.

## Contributing

This package is part of the Adobe Commerce SDK monorepo. Refer to the [Contributing Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/CONTRIBUTING.md) and [Development Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/DEVELOPMENT.md) for information on development setup and guidelines.
