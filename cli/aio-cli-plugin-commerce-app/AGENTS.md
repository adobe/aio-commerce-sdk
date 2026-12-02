# `@adobe/aio-cli-plugin-commerce-app` Package

The oclif plugin with the `aio commerce app` commands. The facade plugin `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`) pulls it in under `aio commerce`. Neither plugin imports from the other.

## Conventions

The `aio commerce` plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. That file is the source of truth; fetch it instead of keeping a copy here. Read it before you add or change a command, and raise a gap in it instead of inventing a rule. How this plugin applies it is in the README, section "How this plugin applies the conventions"; keep that section current when a command changes.

## Commands

- Every command extends the plugin's base command, which parses flags and arguments, adds `--verbose`, runs the command from the app project's root and turns a thrown error into the error output and exit code.
- A command reports a failure by throwing the plugin's command error with a kebab-case `code`, a `message`, an optional `hint` and an exit code. Any other error becomes `unexpected-error` with exit code 1. Add every new code to the table in `README.md`.
- A command gets `--json` (`static enableJsonFlag = true`) only when a script uses its result. `run()` returns that result.
- Human output goes through `@clack/prompts`. Diagnostics go through the command's tslog logger, which writes to stderr only with `--verbose` or `DEBUG`. No `consola` and no `console.log`.
- Command logic lives here. The SDK libraries expose programmatic functions only. When a command needs something a library doesn't export, the library gains a public function for it.
- Each command is one file under `source/commands/`, because oclif finds commands by file path. Shared code lives next to it, in one folder per concern. Import a module by its own path, such as `#cams/lifecycle`, as lib-app does; the folders have no index files.

## Tests

The test rules of the `aio-commerce-cli` workspace (its `AGENTS.md`, section "Tests") apply here:

- Integration tests at the mocking boundary by default. Run the real command with the `runCommand` test fixture, from a real app project in a temporary directory, and set environment variables with `vi.stubEnv`. aio's config reads `AIO_*` variables, so tests set the workspace, login and global default that way. Mock HTTP with msw. Don't mock our own modules; the exceptions are the adapters that spawn a process: the detached watcher, the package manager and `aio`.
- The tests run with `CI` set, so aio's login never opens a browser.
- The commands load `@adobe/aio-commerce-lib-app`, and lib-config through it, from the project. Tests use the real ones: the plugin's turbo `test` task packs lib-app and the SDK into `.local-testing/`, the global setup installs lib-app from there once per run at the version its pending changesets release, and `linkPackage` links it into a test project. A test that only needs lib-app's answer passes a `ProjectDescription` to `reconcileProject` or `projectChecks`. Version gates use fixture packages that hold only a `package.json`.
- Tests whose point is installing run the real npm against a local registry (`startRegistry`) that serves the packed packages and redirects every other package to registry.npmjs.org. The other tests replace the package manager adapter, and its fake links the packed lib-app.
- Unit tests only for code that needs no mocks at all.
- No tautological tests, and one test per distinct behavior. Behavior shared by every command (the base command) or by every command that calls the service (login, association, error mapping, following a run) is tested once, not again for each command.
- Take expected values from literals, not from the code under test.

## Tooling

Biome for lint and format, tsdown for the build, Vitest for tests, as in the rest of the SDK. Run `pnpm build`, `pnpm typecheck`, `pnpm check:ci` and `pnpm test` in this folder before a commit. The built plugin must run from the repository with `./bin/run.js`, so keep runtime `dependencies` to packages the build can't bundle.
