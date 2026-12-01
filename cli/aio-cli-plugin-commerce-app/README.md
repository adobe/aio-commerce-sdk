# @adobe/aio-cli-plugin-commerce-app

An oclif plugin for the `aio` CLI that owns the `aio commerce app` commands. The `@adobe/aio-cli-plugin-commerce` plugin aggregates it under the `commerce` topic.

## Commands

| Command | What it does |
| --- | --- |
| `aio commerce app config encryption setup [--dry-run]` | Writes a new `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` to the `.env` file next to the nearest `package.json`. Exits with 0 and changes nothing when the key is already set, in that file or in the environment. |
| `aio commerce app config encryption validate` | Checks that `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY`, from the environment or else from that `.env` file, is 64 hex characters. |

Every command takes `--verbose`, which prints diagnostics to stderr. Setting the `DEBUG` environment variable does the same.

## Exit codes and errors

| Exit code | Meaning                             |
| --------- | ----------------------------------- |
| 0         | Done, or nothing to do.             |
| 1         | Failed.                             |
| 2         | Bad usage, such as an unknown flag. |

A failed command prints its message and a hint to stderr. A command with `--json` prints `{ "error": { "code", "message", "hint"? } }` to stdout instead. The codes are:

| Code | Exit code | Meaning |
| --- | --- | --- |
| `invalid-usage` | 2 | A flag or argument is wrong or missing. |
| `encryption-key-not-set` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is in neither the environment nor the `.env` file. |
| `encryption-key-invalid` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is not 64 hex characters. |
| `unexpected-error` | 1 | Anything else, such as a file the command can't read. `--verbose` shows the details. |

## Development

oclif finds commands by file path, so each command is a file in `source/commands/commerce/app/` and the build emits one file per command in `dist/commands/`.

```sh
pnpm --filter @adobe/aio-cli-plugin-commerce-app build
./cli/aio-cli-plugin-commerce-app/bin/run.js commerce app config encryption validate
```

The build bundles the SDK libraries the commands import, so the built plugin runs from the repository. To try it inside `aio`, run `pnpm pack` in this folder, which writes the tarball to `.local-testing/` at the repository root, then `aio plugins install file:<tarball>`. `pnpm pack` writes `oclif.manifest.json` before packing and removes it afterwards.
