# `@adobe/aio-cli-plugin-commerce-api`

An oclif plugin for the `aio` CLI with the `aio commerce api` commands, which send requests to a Commerce instance's REST and GraphQL APIs with the token of your aio login. It ships with the `@adobe/aio-cli-plugin-commerce` plugin, which has the other `aio commerce` commands.

## Installation

```bash
aio plugins install @adobe/aio-cli-plugin-commerce
```

## Usage

See the [Usage Guide](./docs/usage.md) for what the commands do, and [How this plugin applies the conventions](./docs/conventions.md) for how they report results and pick the instance.

## Development

From this folder, run the commands from their TypeScript source, with the SDK packages of the workspace, through the development entry. It needs no build:

```bash
./bin/dev.js commerce api --help
```

The commands resolve the instance through the instance plugin's hook, so they need `@adobe/aio-cli-plugin-commerce` installed in aio to pick one.

## Contributing

This package is part of the Adobe Commerce SDK monorepo. Refer to the [Contributing Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/CONTRIBUTING.md) and [Development Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/DEVELOPMENT.md) for information on development setup and guidelines.
