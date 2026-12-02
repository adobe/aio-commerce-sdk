# `@adobe/aio-cli-plugin-commerce-app` Package

The oclif plugin with the `aio commerce app` commands. It installs on its own, next to the plugin `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`), which has the other `aio commerce` commands. Neither plugin imports from the other.

## Conventions

The `aio commerce` plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. That file is the source of truth; fetch it instead of keeping a copy here. Read it before you add or change a command, and raise a gap in it instead of inventing a rule. How this plugin applies it is in the README, section "How this plugin applies the conventions"; keep that section current when a command changes.

## Commands

- Every command extends the plugin's base command, which parses flags and arguments, adds `--verbose`, runs the command from the app project's root and turns a thrown error into the error output and exit code.
- A command reports a failure by throwing the plugin's command error with a kebab-case `code`, a `message`, an optional `hint` and an exit code. Any other error becomes `unexpected-error` with exit code 1. Add every new code to the `ErrorCode` union in `source/lib/errors.ts` and to the table in `README.md`. A code that CAMS sent, such as a refusal's, passes through as it is.
- A command gets `--json` (`static enableJsonFlag = true`) only when a script uses its result. `run()` returns that result.
- A command writes only through `this.output` (`#lib/output/streams`), which holds the streams the base command was given: the process's, or a test's own. Human output goes through `@clack/prompts` with `output: this.output.stdout`, and log messages through `this.output.log` (`this.output.stderrLog` for how the command ended), which styles code spans and wraps lines. A message gets clack's empty guide line above it (`log.info(message)`); a call site that continues the message before it uses the level's `tight` variant (`log.info.tight(message)`). Each call site picks one variant, the one that reads best in its common case; it never picks it from a condition. Every list or nesting is a tree drawn with `formatTree` (`├──`, `└──`, as lib-core draws validation issues), never `- ` bullets. Diagnostics go through the command's tslog logger, which writes to stderr only with `--verbose` or `DEBUG`. No `consola` and no `console.log`.
- Command logic lives here. The SDK libraries expose programmatic functions only. When a command needs something a library doesn't export, the library gains a public function for it.

## Layout

- Every command is a folder under `source/commands/`, named for its id without `commerce app`: `source/commands/doctor/` is `aio commerce app doctor`, and `source/commands/install/preview/` is `aio commerce app install preview`. Its `index.ts` holds the command class and nothing else, apart from constants that only the class uses.
- Helpers that only one command uses are files next to its `index.ts`, such as `source/commands/init/templates.ts`, and only that folder imports them, by a relative path. When a second command needs one, it moves to `source/lib/`.
- Code that several commands use lives in `source/lib/` as plain files named for what they do, such as `source/lib/project.ts`, with related files in a folder, such as `source/lib/checks/` or `source/lib/lifecycle/`.
- Import shared code as `#lib/<path>`, such as `#lib/checks/local`. Tests import a command as `#commands/<path>`, such as `#commands/install/preview`.
- A test of shared code mirrors its file under `test/unit/lib/` or `test/integration/lib/`, such as `test/integration/lib/sync/reconcile.test.ts`. Command tests are in `test/integration/commands/`, and `test/integration/cams.test.ts` covers what every command that calls the service shares.
- oclif takes a command's id from its file path under `dist/commands/`, so `tsdown.config.ts` maps each command's output path to its source in `entry`. To add a command, create its folder with an `index.ts` and add its line to `entry`, such as `"commands/commerce/app/doctor": "./source/commands/doctor/index.ts"`.

## Code

- No trivial helpers. A command's own helpers are files in its folder, one file per concern, even when that is a single function. Write the expression, or use es-toolkit for a real generic helper.
- No type guards or shape checks over our own values. Validate external input (the network, the CLI, aio's config, environment variables, files, a child process's output) once where it enters, with valibot, then trust the types. Parse with `parseOrThrow` from `@aio-commerce-sdk/common-utils/valibot`, not `v.parse`, so the error lists the issues.
- Search the SDK before you write anything, and reuse what it has: lib-core's `stringifyError`, `HTTP_NOT_FOUND`, `COMMERCE_ENVS` and `CommerceEnvSchema`; common-utils' `parseOrThrow`; scripting-utils' env, project and process helpers.
- Name a module for what it does, not for who calls it.
- Write a JSDoc comment only when it tells the reader something the name and types don't. Other comments only for a quirk of an external system, an invariant the code can't show, or a link to the issue behind a constraint.
- No cast to please a linter, and no `// SAFETY` comment for one. Fix the type instead.
- Fix the cause, not the symptom. No feature, option or case nobody asked for.

## Tests

Every new or changed test follows these rules. Older tests break them in places; leave those alone unless a change touches them.

- Integration tests at the mocking boundary are the default. For HTTP the boundary is the network, mocked with msw. Our own code and its libraries (ky, valibot) run for real. Don't mock our own modules.
- Run the real command with the `runCommand` test fixture, from a real app project in a temporary directory, and set environment variables with `vi.stubEnv`. The fixture gives the command streams of its own and fails the test when the plugin itself writes to the process's streams or the console instead. Child processes, such as npm, write to the file descriptors directly, and the check doesn't see them. aio's config reads `AIO_*` variables, so tests set the workspace, login and global default that way. The tests run with `CI` set, so aio's login never opens a browser.
- A test replaces a program the plugin spawns with a script of `test/fixtures` that records how it ran: the plugin's binary for the detached watcher, and npm and pnpm on `PATH` (`useFakePackageManager`). The test asserts the recorded command lines.
- The commands load `@adobe/aio-commerce-lib-app`, and lib-config through it, from the project. Tests use the real ones: the plugin's turbo `test` task packs lib-app and the SDK into `.local-testing/`, the global setup installs lib-app from there once per run at its current version, and `withProject` creates a test project with it linked. A test that needs a lib-app release that isn't published yet is `test.skip` with a TODO that names the release. A test that only needs lib-app's answer passes a `ProjectDescription` to `reconcileProject` or `problemAfterSync`. A version gate uses a package with the old version's `package.json` and the packed lib-app's `./config`, which the project lookup needs (`installLibAppWithoutProject`).
- Tests whose point is installing run the real npm against a local registry (`startRegistry`) that serves the packed packages and redirects every other package to registry.npmjs.org. The other tests run the fake package manager, which with `install` links the packed lib-app and writes a `package.json` for every other package the project declares.
- Unit tests only for code worth testing on its own without any mock, such as a pure parser or a code table. A unit test that needs `vi.mock` or `vi.fn` over our own code or a library is an integration test written wrong.
- No tautological tests: no constant asserted against its own value, no `toBeDefined()` on something just built, no mock that returns what the test told it to, nothing the types already guarantee.
- One test per distinct behavior. Shared code is tested once: behavior shared by every command (the base command) or by every command that calls the service (login, association, error mapping, following a run) is not tested again for each command. Behavior specific to one function or command is tested for it. Extend an existing test before you add one.
- Take expected values from literals, not from the code under test.
- Assert behavior, not prose: the exit code, the error `code`, the `--json` document, the files, the requests, which check passed, or a stable fact in the output such as an id, a path or a command. Never a sentence, so rewording a message fails no test. Formatting code (wrapping, trees) is tested with literal inputs and outputs of its own, not through command messages.
- Content big enough to be a file (a big YAML, a real config, a generated output) is a file under `test/fixtures/`. Small content, such as a short `package.json`, a `.env` or a small config, is inline in the test as an array of lines joined with `"\n"`. Content several test files share is one constant in `test/fixtures/project.ts`. A test never depends on how a linter or formatter lays out a fixture.

## Tooling

Biome for lint and format, tsdown for the build, Vitest for tests, as in the rest of the SDK. Run `pnpm build`, `pnpm typecheck`, `pnpm check:ci` and `pnpm test` in this folder before a commit. The built plugin must run from the repository with `./bin/run.js`, so keep runtime `dependencies` to packages the build can't bundle.
