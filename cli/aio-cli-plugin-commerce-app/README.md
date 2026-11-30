# @adobe/aio-cli-plugin-commerce-app

An oclif plugin for the `aio` CLI that owns the `aio commerce app` commands. It has no commands yet. The `@adobe/aio-cli-plugin-commerce` plugin aggregates it under the `commerce` topic.

## Development

Run `pnpm build` before linking, because `aio` loads the compiled commands from `dist/commands`. Each command is a file in `source/commands/commerce/app/` and the build emits one output file per command, because oclif finds commands by file path.

```sh
pnpm --filter @adobe/aio-cli-plugin-commerce-app build
aio plugins:link ./cli/aio-cli-plugin-commerce-app
aio plugins:unlink @adobe/aio-cli-plugin-commerce-app
```

`pnpm pack` writes `oclif.manifest.json` before packing and removes it afterwards, so a linked checkout never loads a stale manifest.
