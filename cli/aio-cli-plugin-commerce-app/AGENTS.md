# `@adobe/aio-cli-plugin-commerce-app` Package

The oclif plugin with the `aio commerce app` commands. It ships with `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`), which has the other `aio commerce` commands. Neither plugin imports from the other.

## Conventions

The `aio commerce` plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/aio-commerce-cli/core/CONVENTIONS.md>. The facade's core package implements the rules that are the same for every plugin, and this plugin builds on it. Fetch the conventions instead of keeping a copy here, read it before you add or change a command, and raise a gap in it instead of inventing a rule. Keep the plugin's usage guide and its conventions doc current when a command changes.

## Commands

- Every command extends the plugin's base command, which builds on the core package's, and reports a failure by throwing the core package's command error with a kebab-case code. Any other error is an unexpected error. A code CAMS sent passes through as it is.
- A command gets `--json` only when a script uses its result.
- A command writes only through the output the base command gives it, never to the process's streams or the console. Each log call site picks the spacing variant that reads best; it never picks it from a condition. Every list goes through the core package's list formatter.
- What every `aio commerce` plugin shares (the base command, errors, flags, prompts, output, diagnostics, the token read) comes from the core package; don't copy it here. A gap in it is raised in the facade.
- Command logic lives in this plugin. The SDK libraries expose programmatic functions only; when a command needs something a library doesn't export, the library gains a public function for it.

## Layout

- A command is a folder named for its id; its entry file holds the command class only. Helpers only that command uses sit next to it. Code several commands use is shared, in plain files named for what they do; it moves there when a second command needs it.
- Tests of shared code mirror its location; command tests sit with the other command tests.

## Code

- No trivial helpers. Write the expression, or use es-toolkit for a real generic helper.
- No type guards or shape checks over our own values. Validate external input (the network, the CLI, aio's config, environment variables, files, a child process's output) once where it enters, with valibot and runtime-utils' parse helper, then trust the types.
- Search the SDK before you write anything, and reuse what it has.
- Name a module for what it does, not for who calls it.
- JSDoc follows the SDK convention in the repository's root `AGENTS.md`. Other comments only for a quirk of an external system, a lint suppression of a faulty rule, or a link to the issue behind a constraint, each in one short sentence.
- No cast to please a linter, and no `// SAFETY` comment for one. Fix the type instead.
- Fix the cause, not the symptom. No feature, option or case nobody asked for.

## Tests

Every new or changed test follows these rules. Older tests break them in places; leave those alone unless a change touches them.

- Integration tests at the mocking boundary are the default: msw for HTTP, a recording script in place of a program the plugin spawns (the package manager, the watcher). Our own code and its libraries run for real; don't mock our own modules.
- Run the real command from a real app project in a temporary directory, with the project's real lib-app. A test that needs a lib-app release that isn't published yet is skipped with a TODO that names the release.
- Unit tests only for code worth testing on its own without any mock, such as a pure parser or a code table.
- No tautological tests: no constant asserted against its own value, no `toBeDefined()` on something just built, no mock that returns what the test told it to, nothing the types already guarantee.
- One test per distinct behavior. Behavior shared by every command, or by every command that calls CAMS, is tested once. Extend an existing test before you add one.
- Take expected values from literals, not from the code under test.
- A bug fix gets a new test only when callers or scripts rely on the broken behavior, it isn't already tested where it lives (core or another package included), and a plausible future change could bring it back. Failing without the fix is not enough. No test that only proves a command now calls a shared, tested helper, and none that defends human output layout (a name shown once, a row that no longer prints, whole output compared line by line).
- Assert behavior, not prose: the exit code, the error code, the `--json` document, the files, the requests, which check passed, or a stable fact such as an id, a path or a command. Never a sentence. Formatting code is tested with literal inputs and outputs of its own.
- Content big enough to be a file is a fixture file; small content is inline in the test as an array of lines joined with `"\n"`. A test never depends on how a linter or formatter lays out a fixture.

## Tooling

Biome, tsdown and Vitest, as in the rest of the SDK. Run `pnpm build`, `pnpm typecheck`, `pnpm check:ci` and `pnpm test` in this folder before a commit.

- Run the commands from source through the development bin script, which needs no build. The built plugin doesn't run inside the repository, where lib-core resolves to its TypeScript source; unreleased SDK changes reach a real install through an alpha snapshot.
- lib-core is a runtime dependency. lib-app is a devDependency: the plugin uses only its types and loads the project's own lib-app.
- The SDK's private and internal packages are devDependencies, which the build bundles. The facade's core package, `@adobe/aio-cli-lib-commerce`, is a runtime dependency from npm, so the build leaves it external and npm installs its dependencies with it.
- `dependencies` list what the plugin's own source imports and the peers of the packages it bundles. The plugin hosts those peers, so it never passes them on as peers.
- The build adds the dependencies of the bundled SDK packages to the packed `dependencies`. They are devDependencies only so the built plugin can load them in the repository when packing writes the oclif manifest.
