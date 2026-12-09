# `@adobe/aio-cli-plugin-commerce-api` Package

The oclif plugin with the `aio commerce api` commands, which send requests to a Commerce instance's APIs. It ships with `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`), which has the other `aio commerce` commands and the instance plugin that selects the instance. Neither plugin imports from the other.

## Conventions

The `aio commerce` plugins follow one written contract for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md>. The facade's core package implements the rules that are the same for every plugin, and this plugin builds on it. Fetch the conventions instead of keeping a copy here, read it before you add or change a command, and raise a gap in it instead of inventing a rule. Keep [docs/usage.md](docs/usage.md) and [docs/conventions.md](docs/conventions.md) current when a command changes.

## Commands

- Every command extends the plugin's base command, which builds on the core package's, and reports a failure by throwing the core package's command error with a kebab-case code. Any other error is an unexpected error.
- What every `aio commerce` plugin shares (the base command, errors, flags, prompts, output, diagnostics, the token read) comes from the core package; don't copy it here. A gap in it is raised in the facade.
- How a request reaches Commerce lives in `@adobe/aio-commerce-lib-api`: the REST client's URL and store view per flavor, and the GraphQL client's endpoint and credentials. When a command needs something the library doesn't export, the library gains a public function for it.
- The token never leaves the instance: a request follows no redirect, and `http` refuses a path outside the REST API.

## Layout

- A command is a folder named for its id; its entry file holds the command class only. Helpers only that command uses sit next to it. Code both commands use is in `source/lib/`.

## Code

- No type guards or shape checks over our own values. Validate external input (the network, the CLI, a hook's answer, files) once where it enters, with valibot, then trust the types.
- JSDoc follows the SDK convention in the repository's root `AGENTS.md`. Other comments only for a quirk of an external system or a lint suppression of a faulty rule, each in one short sentence.
- No cast to please a linter. Fix the type instead.

## Tests

- Integration tests at the mocking boundary: msw for Commerce, a temporary aio config from the core package's `/testing` for the login, and the fakes of the instance plugin's hooks from `@aio-commerce-sdk/test-utils/cli`. Our own code and its libraries run for real.
- Unit tests only for code worth testing on its own without any mock.
- No tautological tests, one test per distinct behavior, expected values from literals, and assertions on behavior (the exit code, the error code, the `--json` document, the requests sent), never on a sentence.

## Tooling

Biome, tsdown and Vitest, as in the rest of the SDK. Run `pnpm build`, `pnpm typecheck`, `pnpm check:ci` and `pnpm test` in this folder before a commit.

- Run the commands from source through `./bin/dev.js`, which needs no build. The built plugin doesn't run inside the repository, where the SDK's packages resolve to their TypeScript source; unreleased SDK changes reach a real install through an alpha snapshot.
- The SDK libraries the commands call are devDependencies, which the build bundles for now. The facade's core package, `@adobe/aio-cli-lib-commerce`, is a runtime dependency from npm, so the build leaves it external.
