# `@adobe/aio-cli-plugin-commerce-app` Package

The oclif plugin with the `aio commerce app` commands. The facade plugin `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`) pulls it in under `aio commerce`. Neither plugin imports from the other.

## Conventions

The `aio commerce` plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. That file is the source of truth; fetch it instead of keeping a copy here. Read it before you add or change a command, and raise a gap in it instead of inventing a rule. How this plugin applies it is in the README, section "How this plugin applies the conventions"; keep that section current when a command changes.

## Commands

- Every command extends the plugin's base command, which parses flags and arguments, adds `--verbose`, runs the command from the app project's root and turns a thrown error into the error output and exit code.
- A command reports a failure by throwing the plugin's command error with a kebab-case `code`, a `message`, an optional `hint` and an exit code. Any other error becomes `unexpected-error` with exit code 1. Add every new code to the `ErrorCode` union in `base/error.ts` and to the table in `README.md`. A code that CAMS sent, such as a refusal's, passes through as `{ passthrough: code }`.
- A command gets `--json` (`static enableJsonFlag = true`) only when a script uses its result. `run()` returns that result.
- A command writes only through `this.output` (`#output/streams`), which holds the streams the base command was given: the process's, or a test's own. Human output goes through `@clack/prompts` with `output: this.output.stdout`, and log messages through `this.output.log` (`this.output.stderrLog` for how the command ended), which styles code spans and wraps lines. A message gets clack's empty guide line above it (`log.info(message)`); a call site that continues the message before it uses the level's `tight` variant (`log.info.tight(message)`), and one that decides from a condition picks the method. Every list or nesting is a tree drawn with `formatTree` (`├──`, `└──`, as lib-core draws validation issues), never `- ` bullets. Diagnostics go through the command's tslog logger, which writes to stderr only with `--verbose` or `DEBUG`. No `consola` and no `console.log`.
- Command logic lives here. The SDK libraries expose programmatic functions only. When a command needs something a library doesn't export, the library gains a public function for it.
- Each command is one file under `source/commands/`, because oclif finds commands by file path. Shared code lives next to it, in one folder per concern. Import a module by its own path, such as `#cams/lifecycle`, as lib-app does; the folders have no index files.

## Code

- No trivial helpers and no files with a single helper. Write the expression, or use es-toolkit for a real generic helper.
- No type guards or shape checks over our own values. Validate external input (the network, the CLI, aio's config, environment variables, files, a child process's output) once where it enters, with valibot, then trust the types. Parse with `parseOrThrow` from `@aio-commerce-sdk/common-utils/valibot`, not `v.parse`, so the error lists the issues.
- Search the SDK before you write anything, and reuse what it has: lib-core's `stringifyError`, `HTTP_NOT_FOUND`, `COMMERCE_ENVS` and `CommerceEnvSchema`; common-utils' `parseOrThrow`; scripting-utils' env, project and process helpers.
- Name a module for what it does, not for who calls it. `base/` holds only what every command needs.
- Every export has a JSDoc comment. Other comments only for a quirk of an external system, an invariant the code can't show, or a link to the issue behind a constraint.
- No cast to please a linter, and no `// SAFETY` comment for one. Fix the type instead.
- Fix the cause, not the symptom. No feature, option or case nobody asked for.

## Tests

The test rules of the `aio-commerce-cli` workspace (its `AGENTS.md`, section "Tests") apply here:

- Integration tests at the mocking boundary by default. Run the real command with the `runCommand` test fixture, from a real app project in a temporary directory, and set environment variables with `vi.stubEnv`. The fixture gives the command streams of its own and fails the test when the plugin itself writes to the process's streams or the console instead. Child processes, such as npm and `aio`, write to the file descriptors directly, and the check doesn't see them. aio's config reads `AIO_*` variables, so tests set the workspace, login and global default that way. Mock HTTP with msw. Don't mock our own modules; the exceptions are the adapters that spawn a process: the detached watcher, the package manager and `aio`.
- The tests run with `CI` set, so aio's login never opens a browser.
- The commands load `@adobe/aio-commerce-lib-app`, and lib-config through it, from the project. Tests use the real ones: the plugin's turbo `test` task packs lib-app and the SDK into `.local-testing/`, the global setup installs lib-app from there once per run at the version its pending changesets release, and `linkPackage` links it into a test project. A test that only needs lib-app's answer passes a `ProjectDescription` to `reconcileProject` or `projectChecks`. Version gates use fixture packages that hold only a `package.json`.
- Tests whose point is installing run the real npm against a local registry (`startRegistry`) that serves the packed packages and redirects every other package to registry.npmjs.org. The other tests replace the package manager adapter, and its fake links the packed lib-app.
- Unit tests only for code that needs no mocks at all.
- No tautological tests, and one test per distinct behavior. Behavior shared by every command (the base command) or by every command that calls the service (login, association, error mapping, following a run) is tested once, not again for each command.
- Take expected values from literals, not from the code under test.
- Assert behavior, not prose: the exit code, the error `code`, the `--json` document, the files, the requests, which check passed, or a stable fact in the output such as an id, a path or a command. Never a sentence, so rewording a message fails no test.
- Content big enough to be a file (a big YAML, a real config, a generated output) is a file under `test/fixtures/`. Small content, such as a short `package.json`, a `.env` or a small config, is inline in the test as an array of lines joined with `"\n"`. Content several test files share is one constant in `test/fixtures/project.ts`.

## Tooling

Biome for lint and format, tsdown for the build, Vitest for tests, as in the rest of the SDK. Run `pnpm build`, `pnpm typecheck`, `pnpm check:ci` and `pnpm test` in this folder before a commit. The built plugin must run from the repository with `./bin/run.js`, so keep runtime `dependencies` to packages the build can't bundle.
