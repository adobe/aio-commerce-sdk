# `@adobe/aio-cli-plugin-commerce-app` Package

The oclif plugin with the `aio commerce app` commands. It installs on its own, next to `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`), which has the other `aio commerce` commands. Neither plugin imports from the other.

## Conventions

The `aio commerce` plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. Fetch it instead of keeping a copy here, read it before you add or change a command, and raise a gap in it instead of inventing a rule. Keep the README's section on how this plugin applies the conventions current when a command changes.

## Commands

- Every command extends the plugin's base command and reports a failure by throwing the plugin's command error with a kebab-case code. Any other error is an unexpected error. A new code goes into the plugin's list of codes and the README's table; a code CAMS sent passes through as it is.
- A command gets `--json` only when a script uses its result.
- A command writes only through the output the base command gives it, never to the process's streams or the console. Each log call site picks the spacing variant that reads best; it never picks it from a condition. Every list or nesting is a tree, never bullets.
- Command logic lives in this plugin. The SDK libraries expose programmatic functions only; when a command needs something a library doesn't export, the library gains a public function for it.

## Layout

- A command is a folder named for its id; its entry file holds the command class only. Helpers only that command uses sit next to it. Code several commands use is shared, in plain files named for what they do; it moves there when a second command needs it.
- oclif finds commands by their path in the build output, so the build maps each command explicitly: a new command needs its entry in the build config.
- Tests of shared code mirror its location; command tests sit with the other command tests.

## Code

- No trivial helpers. Write the expression, or use es-toolkit for a real generic helper.
- No type guards or shape checks over our own values. Validate external input (the network, the CLI, aio's config, environment variables, files, a child process's output) once where it enters, with valibot and `parseOrThrow`, then trust the types.
- Search the SDK before you write anything, and reuse what it has.
- Name a module for what it does, not for who calls it.
- Write a JSDoc comment only when it tells the reader something the name and types don't. Other comments only for a quirk of an external system, an invariant the code can't show, or a link to the issue behind a constraint.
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
- Assert behavior, not prose: the exit code, the error code, the `--json` document, the files, the requests, which check passed, or a stable fact such as an id, a path or a command. Never a sentence. Formatting code is tested with literal inputs and outputs of its own.
- Content big enough to be a file is a fixture file; small content is inline in the test as an array of lines joined with `"\n"`. A test never depends on how a linter or formatter lays out a fixture.

## Tooling

Biome, tsdown and Vitest, as in the rest of the SDK. Run `pnpm build`, `pnpm typecheck`, `pnpm check:ci` and `pnpm test` in this folder before a commit. The built plugin must run from the repository with `./bin/run.js`, so keep runtime `dependencies` to packages the build can't bundle.
