# `@adobe/aio-cli-plugin-commerce-app` Package

The oclif plugin with the `aio commerce app` commands. The facade plugin `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`) pulls it in under `aio commerce`. Neither plugin imports from the other.

## Conventions

Both plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output. While the CLI is in development it lives outside this repository, in the `aio-commerce-cli` workspace at `.local/cli-conventions.md`. Read it before you add or change a command, and raise a gap in it instead of inventing a rule.

How this package applies it:

- Every command extends `BaseCommand` from `source/base-command.ts`, which parses the flags into `this.flags`, adds `--verbose` and turns a thrown error into the error output and exit code.
- A command reports a failure by throwing `CommandError` with a kebab-case `code`, a `message`, an optional `hint` and an exit code. Any other error becomes `unexpected-error` with exit code 1. Add every new code to the table in `README.md`.
- A command gets `--json` (`static enableJsonFlag = true`) only when a script uses its result. `run()` returns that result.
- Human output goes through `@clack/prompts`. Diagnostics go through `this.logger` (tslog), which writes to stderr only with `--verbose` or `DEBUG`. No `consola` and no `console.log`.
- Command logic lives here. The SDK libraries expose programmatic functions only. When a command needs something a library doesn't export, the library gains a public function for it.
- Each command is one file under `source/commands/`, because oclif finds commands by file path. Shared code goes next to `base-command.ts`, outside `source/commands/`.
- The build bundles the workspace libraries the commands import (they are `devDependencies`), so the built plugin runs from the repository with `./bin/run.js`. Keep runtime `dependencies` to packages the bundle can't include.

## Tests

The test rules of the `aio-commerce-cli` workspace (its `AGENTS.md`, section "Tests") apply here:

- Integration tests at the mocking boundary by default. Run the real command with `runCommand` from `test/fixtures/run-command.ts`, against real files in a temporary directory (`withTempFiles` and `withChdir` from `@aio-commerce-sdk/scripting-utils/filesystem`) and with `vi.stubEnv` for environment variables. Mock HTTP with msw. Don't mock our own modules.
- Unit tests only for code that needs no mocks at all.
- No tautological tests, and one test per distinct behavior: test `BaseCommand` behavior once in `test/integration/base-command.test.ts`, not again for each command.
- Take expected values from literals, not from the code under test.
